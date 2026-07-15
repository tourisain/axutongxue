$ErrorActionPreference = 'Stop'
$workDir = 'D:\axu'
$ftpHost = '43.153.150.136'
$ftpUser = 'axutongxue'
$ftpPassFile = Join-Path $PSScriptRoot 'ftp-pass.txt'
$ftpPass = (Get-Content $ftpPassFile -Raw -Encoding UTF8).Trim()

$filesToUpload = @(
    @{ Local = 'api\config.php'; Remote = '/api/config.php' }
    @{ Local = 'api\ping.php'; Remote = '/api/ping.php' }
    @{ Local = 'api\collect.php'; Remote = '/api/collect.php' }
    @{ Local = 'api\query.php'; Remote = '/api/query.php' }
    @{ Local = 'api\data\.htaccess'; Remote = '/api/data/.htaccess' }
)

# Create /api and /api/data directories via MKD (ignore if exists)
Write-Host "Ensuring remote directories exist..."
$dirsToCreate = @('/api', '/api/data')
foreach ($dir in $dirsToCreate) {
    try {
        $req = [System.Net.FtpWebRequest]::Create('ftp://' + $ftpHost + $dir)
        $req.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
        $req.Method = [System.Net.WebRequestMethods+Ftp]::MakeDirectory
        $req.UseBinary = $true
        $resp = $req.GetResponse()
        Write-Host "  Created: $dir" -ForegroundColor Green
        $resp.Close()
    } catch {
        Write-Host "  Exists or skipped: $dir" -ForegroundColor Yellow
    }
}

$uploadCount = 0
foreach ($f in $filesToUpload) {
    $localPath = Join-Path $workDir $f.Local
    if (-not (Test-Path $localPath)) {
        Write-Host "SKIP (not found): $($f.Local)" -ForegroundColor Yellow
        continue
    }
    $ftpUri = 'ftp://' + $ftpHost + $f.Remote
    Write-Host "Uploading: $($f.Local) -> $($f.Remote) ..."
    try {
        $wc = New-Object System.Net.WebClient
        $wc.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
        $wc.Proxy = $null
        $wc.UploadFile($ftpUri, $localPath)
        $wc.Dispose()
        $uploadCount++
        Write-Host "  OK" -ForegroundColor Green
    } catch {
        Write-Host ("  FAILED: " + $_.Exception.Message) -ForegroundColor Red
    }
}

Write-Host ""
Write-Host ("Upload complete: $uploadCount / " + $filesToUpload.Count + " files") -ForegroundColor Cyan

# Test PHP availability
Write-Host ""
Write-Host "Testing PHP availability via ping.php..."
Start-Sleep -Seconds 2
try {
    $wc = New-Object System.Net.WebClient
    $wc.Proxy = $null
    $resp = $wc.DownloadString('https://axutongxue.com.cn/api/ping.php')
    $wc.Dispose()
    Write-Host "PHP RESPONSE:" -ForegroundColor Cyan
    Write-Host $resp
    $json = $resp | ConvertFrom-Json
    if ($json.status -eq 'ok') {
        Write-Host ""
        Write-Host "PHP IS AVAILABLE! Version: $($json.php)" -ForegroundColor Green
        Write-Host "Data dir writable: $($json.data_writable)" -ForegroundColor Green
    }
} catch {
    Write-Host ("PHP test FAILED: " + $_.Exception.Message) -ForegroundColor Red
    Write-Host "Response may indicate PHP not supported on this server" -ForegroundColor Yellow
}

# Test collect endpoint
Write-Host ""
Write-Host "Testing collect endpoint..."
try {
    $testEvent = @{
        events = @(@{
            type = 'pageview'
            path = '/test-php-collect'
            ref = ''
            dev = 'desktop'
            lang = 'zh-CN'
            ts = [int64](Get-Date -UFormat %s) * 1000
        })
    } | ConvertTo-Json -Depth 5
    $wc = New-Object System.Net.WebClient
    $wc.Proxy = $null
    $wc.Headers.Add('Content-Type', 'application/json')
    $wc.Headers.Add('Origin', 'https://axutongxue.com.cn')
    $resp = $wc.UploadString('https://axutongxue.com.cn/api/collect.php', 'POST', $testEvent)
    $wc.Dispose()
    Write-Host "COLLECT RESPONSE: $resp" -ForegroundColor Green
} catch {
    Write-Host ("Collect test FAILED: " + $_.Exception.Message) -ForegroundColor Red
}
