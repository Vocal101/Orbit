$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath "$PSScriptRoot\nightshift\engine"
$previousFlags = $env:RUSTFLAGS
try {
    $env:RUSTFLAGS = "$previousFlags --remap-path-prefix=$env:USERPROFILE=profile".Trim()
    & cargo build --locked --release --target-dir target
    if ($LASTEXITCODE -ne 0) { throw 'Night Shift engine build failed.' }
    [System.IO.Directory]::CreateDirectory("$PSScriptRoot\nightshift\bin") | Out-Null
    Copy-Item -LiteralPath 'target\release\sleepytoken.exe' -Destination "$PSScriptRoot\nightshift\bin\sleepytoken.exe" -Force
} finally {
    $env:RUSTFLAGS = $previousFlags
    Pop-Location
}
