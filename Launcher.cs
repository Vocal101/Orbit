using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("Orbit")]
[assembly: AssemblyDescription("Local AI workspace")]
[assembly: AssemblyProduct("Orbit")]
[assembly: AssemblyVersion("1.0.0.0")]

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

    [STAThread] static int Main(string[] args) {
        bool quiet = Array.IndexOf(args, "--server-only") >= 0;
        try {
            string dir = PrepareRuntime();
            var info = new ProcessStartInfo(Path.Combine(dir, "node.exe"), quiet ? "server.mjs" : "server.mjs --open") {
                WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true
            };
            using (var app = Process.Start(info)) {
                if (app.WaitForExit(3000) && app.ExitCode != 0)
                    throw new InvalidOperationException("The local service couldn't start. Check port 47736.");
            }
            return 0;
        } catch (Exception e) {
            if (!quiet) MessageBox.Show(e.Message, "Orbit", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}

