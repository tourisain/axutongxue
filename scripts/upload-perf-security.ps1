$ErrorActionPreference = 'Stop'
$workDir = 'D:\axu'
$ftpHost = '43.153.150.136'
$ftpUser = 'axutongxue'
$ftpPassFile = Join-Path $PSScriptRoot 'ftp-pass.txt'
$ftpPass = (Get-Content $ftpPassFile -Raw -Encoding UTF8).Trim()

# Modified files for performance, dark mode stability, and security
$filesToUpload = @(
    'index.html',
    'tools.html',
    'scenes.html',
    'updates.html',
    'reply.html',
    'css\style.css',
    'css\responsive.css',
    'css\dark-mode.css',
    'js\jquery.js',
    'js\find.js',
    'js\ribbons.js',
    'js\mouse-click.js',
    'js\idle-effects.js'
)

$uploadCount = 0
foreach ($fileName in $filesToUpload) {
    $localPath = Join-Path $workDir $fileName
    if (-not (Test-Path $localPath)) {
        Write-Host "SKIP (not found): $fileName" -ForegroundColor Yellow
        continue
    }
    # Convert Windows path to FTP path
    $ftpPath = '/' + ($fileName -replace '\\', '/')
    $ftpUri = 'ftp://' + $ftpHost + $ftpPath
    Write-Host "Uploading: $fileName -> $ftpPath ..."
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

# Also delete source.html from server (security cleanup)
Write-Host ""
Write-Host "Deleting source.html from server (security cleanup)..."
try {
    $deleteUri = 'ftp://' + $ftpHost + '/source.html'
    $req = [System.Net.FtpWebRequest]::Create($deleteUri)
    $req.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
    $req.Method = [System.Net.WebRequestMethods+Ftp]::DeleteFile
    $req.UseBinary = $true
    $resp = $req.GetResponse()
    Write-Host "  source.html deleted from server" -ForegroundColor Green
    $resp.Close()
} catch {
    Write-Host ("  source.html delete skipped: " + $_.Exception.Message) -ForegroundColor Yellow
}

# HTTPS verification
Write-Host ""
Write-Host "Verifying via HTTPS..."
Start-Sleep -Seconds 2

$verifyUrls = @(
    @{ Url = 'https://axutongxue.com.cn/'; Check = 'Content-Security-Policy' }
    @{ Url = 'https://axutongxue.com.cn/'; Check = 'passive:true' }
    @{ Url = 'https://axutongxue.com.cn/css/responsive.css'; Check = 'overscroll-behavior' }
    @{ Url = 'https://axutongxue.com.cn/css/dark-mode.css'; Check = 'transition' }
    @{ Url = 'https://axutongxue.com.cn/js/jquery.js'; Check = 'getPreferredMode' }
    @{ Url = 'https://axutongxue.com.cn/js/find.js'; Check = 'passive:true' }
    @{ Url = 'https://axutongxue.com.cn/js/ribbons.js'; Check = 'will-change' }
)

foreach ($v in $verifyUrls) {
    try {
        $wc = New-Object System.Net.WebClient
        $wc.Proxy = $null
        $content = $wc.DownloadString($v.Url)
        $wc.Dispose()
        if ($content -match [regex]::Escape($v.Check)) {
            Write-Host ("PASS: " + $v.Url + " contains '" + $v.Check + "'") -ForegroundColor Green
        } else {
            Write-Host ("WARN: " + $v.Url + " does NOT contain '" + $v.Check + "'") -ForegroundColor Yellow
        }
    } catch {
        Write-Host ("FAIL: " + $v.Url + " - " + $_.Exception.Message) -ForegroundColor Red
    }
}

# Verify source.html is gone
try {
    $wc = New-Object System.Net.WebClient
    $wc.Proxy = $null
    $wc.DownloadString('https://axutongxue.com.cn/source.html')
    $wc.Dispose()
    Write-Host "WARN: source.html still accessible on server" -ForegroundColor Yellow
} catch {
    Write-Host "PASS: source.html no longer accessible (deleted)" -ForegroundColor Green
}
