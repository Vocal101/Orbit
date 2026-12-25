param([switch]$DesktopShortcut)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$version = & $node -p 'process.version'
if ((& $node -p 'process.platform+process.arch') -ne 'win32x64' -or $version -notlike 'v24.*') {
    throw 'Use Windows x64 Node 24 for this build.'
}
$notice = "licenses/node-$version.txt"
if (-not (Test-Path -LiteralPath $notice)) { throw "Add the matching Node.js distribution license as $notice." }
if ((Get-AuthenticodeSignature -LiteralPath $node).Status -ne 'Valid') { throw 'Node.js signature verification failed.' }
& .\webview.ps1
& .\build-engine.ps1
& $node build.mjs
if ($LASTEXITCODE -ne 0) {throw 'Frontend build failed.'}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$build = Join-Path $PSScriptRoot 'build'
[System.IO.Directory]::CreateDirectory($build) | Out-Null
$payload = Join-Path $build 'Orbit.zip'
if (Test-Path -LiteralPath $payload) { Remove-Item -LiteralPath $payload }
# Only ship the runtime, built assets and third-party notices.
$entries = @(
  'lib/forecast.mjs', 'nightshift/lib/review.mjs',
  'server.mjs', 'claude-status.mjs', 'lib/logs.mjs', 'lib/indexer.mjs', 'lib/night.mjs', 'lib/wake-agent.mjs', 'lib/model-catalog.mjs', 'nightshift/lib/profiles.mjs', 'nightshift/lib/wake.mjs',
  'nightshift/bin/sleepytoken.exe', 'nightshift/lib/runner.mjs', 'nightshift/lib/common.mjs',
  'nightshift/lib/recurrence.mjs', 'nightshift/lib/plan.mjs', 'nightshift/lib/continuous.mjs', 'nightshift/lib/snapshot.mjs', 'nightshift/lib/sweep.mjs',
  'public/office.js', 'licenses/three.txt',
  'public/night.png', 'licenses/sleepytoken.txt', 'public/index.html', 'public/app.css', 'public/app.js', 'public/icon.ico', 'public/icon.png',
  'public/dusk.png', 'public/inter.woff2', 'public/space-grotesk.woff2',
  'licenses/lucide-react.txt', 'licenses/react.txt', 'licenses/react-dom.txt',
  'licenses/scheduler.txt', 'licenses/inter.txt', 'licenses/space-grotesk.txt', $notice
)
$archive = [System.IO.Compression.ZipFile]::Open($payload, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($dll in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')) {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $build $dll), $dll) | Out-Null
    }
    foreach ($license in @('webview2-license.txt','webview2-notice.txt')) {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $build $license), "licenses/$license") | Out-Null
    }
    foreach ($entry in $entries) {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $PSScriptRoot $entry), $entry) | Out-Null
    }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $node, 'node.exe') | Out-Null
} finally { $archive.Dispose() }
$compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compiler /nologo /target:winexe /optimize+ /platform:x64 /reference:Microsoft.CSharp.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:build\Microsoft.Web.WebView2.Core.dll /reference:build\Microsoft.Web.WebView2.WinForms.dll /win32icon:public\icon.ico /resource:build\Orbit.zip,Orbit.zip /out:build\Orbit.exe Launcher.cs Desktop.cs
if ($LASTEXITCODE -ne 0) {throw 'Orbit executable build failed.'}
$target = Join-Path $PSScriptRoot 'Orbit.exe'
Copy-Item -LiteralPath (Join-Path $build 'Orbit.exe') -Destination $target -Force
Get-FileHash -LiteralPath $target -Algorithm SHA256
if ($DesktopShortcut) {
    $desktop = [Environment]::GetFolderPath('Desktop')
    $shortcutPath = Join-Path $desktop 'Orbit.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($shortcutPath)
    if ((Test-Path -LiteralPath $shortcutPath) -and $link.TargetPath -ne $target) {throw 'A different desktop shortcut exists.'}
    $link.TargetPath = $target
    $link.WorkingDirectory = $PSScriptRoot
    $link.Description = 'Local AI workspace for Codex, Claude Code and Night Shift'
    $link.IconLocation = "$target,0"
    $link.Save()
    Write-Output $shortcutPath
}

