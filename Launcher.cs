using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Net;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Orbit")]
[assembly: AssemblyDescription("Local AI workspace")]
[assembly: AssemblyProduct("Orbit")]
[assembly: AssemblyVersion("1.8.1.0")]

static class Launcher {
    // Unpack once per build, independent of the location of Orbit.exe.
    static string PrepareRuntime() {
        var self = Assembly.GetExecutingAssembly();
        var store = Environment.GetEnvironmentVariable("ORBIT_HOME");
        if (String.IsNullOrWhiteSpace(store))
            store = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Orbit");
        var cache = Path.Combine(Path.GetFullPath(store), "apps");
        var root = Path.Combine(cache, self.ManifestModule.ModuleVersionId.ToString("N"));
        if (Directory.Exists(root)) return root;
        Directory.CreateDirectory(cache);
        string staging = Path.Combine(cache, "staging-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);
        try {
            using (var payload = self.GetManifestResourceStream("Orbit.zip"))
            using (var archive = new ZipArchive(payload, ZipArchiveMode.Read)) {
                foreach (var entry in archive.Entries) {
                    string dest = Path.GetFullPath(Path.Combine(staging, entry.FullName));
                    if (!dest.StartsWith(staging + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("Invalid Orbit package.");
                    Directory.CreateDirectory(Path.GetDirectoryName(dest));
                    entry.ExtractToFile(dest);
                }
            }
            try { Directory.Move(staging, root); }
            catch (IOException) { if (!Directory.Exists(root)) throw; }
        } finally {
            if (Directory.Exists(staging) && Path.GetDirectoryName(staging) == cache &&
                Path.GetFileName(staging).StartsWith("staging-")) Directory.Delete(staging, true);
        }
        return root;
    }

    static bool Healthy(string origin) {
        try {
            var request = (HttpWebRequest)WebRequest.Create(origin + "/health");
            request.Proxy = null;
            request.AllowAutoRedirect = false;
            request.Timeout = request.ReadWriteTimeout = 650;
            using (var response = request.GetResponse())
            using (var reader = new StreamReader(response.GetResponseStream()))
                return reader.ReadToEnd() == "{\"app\":\"Orbit\"}";
        } catch (WebException) { return false; }
    }

    static void EnsureServer(string dir, string origin) {
        if (Healthy(origin)) return;
        var info = new ProcessStartInfo(Path.Combine(dir, "node.exe"), "server.mjs") {
            WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true
        };
        info.EnvironmentVariables["ORBIT_LAUNCHER"] = Assembly.GetExecutingAssembly().Location;
        using (var server = Process.Start(info)) {
            for (int i = 0; i < 100; i++) {
                if (Healthy(origin)) return;
                if (server.HasExited) break;
                Thread.Sleep(100);
            }
        }
        throw new InvalidOperationException("Orbit couldn't reach its local service at " + origin);
    }

    // Only called after an explicit opt-in in the schedule editor. The shortcut
    // starts the existing user-local service without opening a desktop window.
    static int SignInShortcut(bool enable, string startup) {
        if (String.IsNullOrWhiteSpace(startup) || !Directory.Exists(startup)) return 1;
        var file = Path.Combine(startup, "Orbit Night Shift.lnk");
        var exe = Assembly.GetExecutingAssembly().Location;
        const string description = "Start Orbit in the background for recurring Night Shift runs";
        bool exists = File.Exists(file);
        if (!enable && !exists) return 0;
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true));
        dynamic link = shell.CreateShortcut(file);
        if (exists && (link.Description != description || link.Arguments != "--server-only")) return 1;
        if (enable) {
            link.TargetPath = exe;
            link.WorkingDirectory = Path.GetDirectoryName(exe);
            link.Arguments = "--server-only";
            link.Description = description;
            link.Save();
        } else File.Delete(file);
        return 0;
    }

    [STAThread] static int Main(string[] args) {
        if (args.Length == 1 && (args[0] == "--enable-sign-in" || args[0] == "--disable-sign-in")) {
            try { return SignInShortcut(args[0] == "--enable-sign-in", Environment.GetFolderPath(Environment.SpecialFolder.Startup)); } catch { return 1; }
        }
        bool quiet = Array.IndexOf(args, "--server-only") >= 0;
        try {
            string dir = PrepareRuntime();
            int port = int.Parse(Environment.GetEnvironmentVariable("ORBIT_PORT") ?? "47736");
            string origin = "http://127.0.0.1:" + port;
            EnsureServer(dir, origin);
            if (quiet) return 0;
            bool first;
            using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\Orbit.Desktop." + port, out first)) {
                if (!first) { signal.Set(); return 0; }
                AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs eventArgs) {
                    string name = new AssemblyName(eventArgs.Name).Name;
                    if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
                    return Assembly.LoadFrom(Path.Combine(dir, name + ".dll"));
                };
                Desktop.Run(origin, dir, Directory.GetParent(dir).Parent.FullName, signal);
            }
            return 0;
        } catch (Exception e) {
            if (!quiet) MessageBox.Show(e.Message, "Orbit", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}

