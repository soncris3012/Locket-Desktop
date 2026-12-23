$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:GOOS = 'windows'
$env:GOARCH = 'amd64'
$env:CGO_ENABLED = '0'
go build -trimpath -buildvcs=false -ldflags '-H windowsgui -s -w' -o Sona.exe .
if ($LASTEXITCODE -ne 0) {throw "Build failed"}
Get-FileHash Sona.exe -Algorithm SHA256
