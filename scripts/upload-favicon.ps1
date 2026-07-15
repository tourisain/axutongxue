$ErrorActionPreference = 'Stop'
$ftpHost = '43.153.150.136'
$ftpUser = 'axutongxue'
$ftpPassFile = Join-Path $PSScriptRoot 'ftp-pass.txt'
$ftpPass = (Get-Content $ftpPassFile -Raw -Encoding UTF8).Trim()

$files = @(
    @{ Local = 'd:\axu\favicon.ico'; Remote = '/favicon.ico' }
)

foreach ($f in $files) {
    $uri = 'ftp://' + $ftpHost + $f.Remote
    Write-Host "Uploading $($f.Local) -> $uri"
    $wc = New-Object System.Net.WebClient
    $wc.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
    $wc.Proxy = $null
    $wc.UploadFile($uri, $f.Local)
    $localSize = (Get-Item $f.Local).Length
    Write-Host "OK: uploaded $localSize bytes"
}

Write-Host ""
Write-Host "=== Verifying upload via HTTPS ==="
Start-Sleep -Seconds 2
$wc2 = New-Object System.Net.WebClient
$wc2.Proxy = $null
$bytes = $wc2.DownloadData("https://axutongxue.com.cn/favicon.ico")
Write-Host "Server favicon.ico: $($bytes.Length) bytes"
$head = $bytes[0..5]
$hex = ($head | ForEach-Object { $_.ToString('X2') }) -join ' '
Write-Host "Magic bytes: $hex"
if ($hex.StartsWith('00 00 01 00')) { Write-Host "Format: VALID ICO on server" }
if ($bytes.Length -lt 10240) { Write-Host "OK: Within Bing's 10KB limit" } else { Write-Host "WARNING: Still exceeds 10KB" }
