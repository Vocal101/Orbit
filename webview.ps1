# Acquire the pinned WinForms WebView2 SDK at build time only.
$ErrorActionPreference = 'Stop'
$version = '1.0.4370.26'
$expected = '1C0DACAC84B70109B3FD42F90C53A0BA942ABC3A87590D7A4E0CCD86E4A06CF4'
$build = Join-Path $PSScriptRoot 'build'
[IO.Directory]::CreateDirectory($build) | Out-Null
$package = Join-Path $build 'webview2.nupkg'
if (!(Test-Path -LiteralPath $package) -or (Get-FileHash -LiteralPath $package).Hash -ne $expected) {
    Invoke-WebRequest -UseBasicParsing "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $package
}
if ((Get-FileHash -LiteralPath $package).Hash -ne $expected) { throw 'WebView2 SDK checksum mismatch.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($package)
try {
    $files = @{
        'lib/net462/Microsoft.Web.WebView2.Core.dll' = 'Microsoft.Web.WebView2.Core.dll'
        'lib/net462/Microsoft.Web.WebView2.WinForms.dll' = 'Microsoft.Web.WebView2.WinForms.dll'
        'runtimes/win-x64/native/WebView2Loader.dll' = 'WebView2Loader.dll'
        'LICENSE.txt' = 'webview2-license.txt'
        'NOTICE.txt' = 'webview2-notice.txt'
    }
    foreach ($key in $files.Keys) {
        [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry($key), (Join-Path $build $files[$key]), $true)
    }
} finally { $archive.Dispose() }
