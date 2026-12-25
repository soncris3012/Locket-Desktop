$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
cargo test --locked
if ($LASTEXITCODE -ne 0) { throw 'Tests failed' }
cargo build --locked --release --bin sona-native
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'target' }
New-Item -ItemType Directory -Force -Path dist | Out-Null
Copy-Item (Join-Path $target 'release/sona-native.exe') 'dist/Sona-Native.exe'
Get-FileHash 'dist/Sona-Native.exe' -Algorithm SHA256
