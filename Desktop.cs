using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// Orbit.exe stays alive for the lifetime of the window. The Windows shell
// uses the normal executable identity and icon when pinning or relaunching it.
sealed class Desktop : Form {
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd, int key, ref int value, int size);
    [DllImport("user32.dll")]
    static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")]
    static extern bool SetForegroundWindow(IntPtr handle);

    readonly string origin, profile;
    readonly WebView2 view;
    readonly EventWaitHandle activate;
    RegisteredWaitHandle subscription;
    NotifyIcon reminder;

    public static void Run(string url, string dir, string store, EventWaitHandle signal) {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) {}
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        CoreWebView2Environment.SetLoaderDllFolderPath(dir);
        using (var window = new Desktop(url, store, signal)) Application.Run(window);
    }

    Desktop(string url, string store, EventWaitHandle signal) {
        origin = url;
        profile = Path.Combine(store, "desktop");
        activate = signal;
        Text = "Orbit";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(14,15,19);
        StartPosition = FormStartPosition.CenterScreen;
        var screen = Screen.FromPoint(Cursor.Position).WorkingArea;
        MinimumSize = new Size(360, 420);
        Size = new Size(Math.Min(1480, screen.Width * 94 / 100), Math.Min(1000, screen.Height * 94 / 100));
        view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = BackColor };
        Controls.Add(view);
    }

    protected override void OnHandleCreated(EventArgs e) {
        base.OnHandleCreated(e);
        int dark = 1;
        DwmSetWindowAttribute(Handle, 20, ref dark, 4);
    }

    protected override async void OnShown(EventArgs e) {
        base.OnShown(e);
        subscription = ThreadPool.RegisterWaitForSingleObject(activate, delegate {
            try {
                BeginInvoke((Action)delegate {
                    if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
                    Activate();
                    SetForegroundWindow(Handle);
                });
            } catch (InvalidOperationException) {}
        }, null, Timeout.Infinite, false);
        try {
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(env);
            if (IsDisposed) return;
            var core = view.CoreWebView2;
            core.Settings.AreHostObjectsAllowed = false;
            core.WebMessageReceived += (sender, message) => {
                if (message.Source != origin + "/") return;
                if (message.WebMessageAsJson == "\"quit\"")
                    BeginInvoke((Action)Close);
                if (message.WebMessageAsJson == "\"quota-reset\"") {
                    if (reminder == null) {
                        reminder = new NotifyIcon { Icon = Icon, Text = "Orbit" };
                        reminder.BalloonTipClosed += delegate { reminder.Visible = false; };
                        reminder.BalloonTipClicked += delegate { activate.Set(); };
                    }
                    reminder.Visible = true;
                    reminder.ShowBalloonTip(6000, "Orbit · Usage", "A plan reset time has arrived. Open Orbit for details.", ToolTipIcon.Info);
                }
            };
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.NavigationStarting += (sender, nav) => {
                Uri target;
                if (!Uri.TryCreate(nav.Uri, UriKind.Absolute, out target) ||
                    target.GetLeftPart(UriPartial.Authority) != origin) nav.Cancel = true;
            };
            core.NewWindowRequested += (sender, popup) => { popup.Handled = true; };
            core.PermissionRequested += (sender, permission) => {
                permission.State = CoreWebView2PermissionState.Deny;
            };
            core.Navigate(origin + "/");
        } catch (Exception ex) {
            if (IsDisposed) return;
            MessageBox.Show(this, "Orbit needs the Microsoft Edge WebView2 Runtime. " + ex.Message +
                "\n\nYou can also open " + origin + " in a browser.", Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    protected override void OnFormClosed(FormClosedEventArgs e) {
        if (reminder != null) reminder.Dispose();
        if (subscription != null) subscription.Unregister(null);
        base.OnFormClosed(e);
    }
}
