$ErrorActionPreference = 'Stop'
$workDir = 'D:\axu'
$ftpHost = '43.153.150.136'
$ftpUser = 'axutongxue'
$ftpPassFile = Join-Path $PSScriptRoot 'ftp-pass.txt'
$ftpPass = (Get-Content $ftpPassFile -Raw -Encoding UTF8).Trim()

# List of modified files to upload
$filesToUpload = @(
    'index.html',
    'tools.html',
    'scenes.html',
    'updates.html',
    'reply.html',
    'llms.txt',
    'ai-site-summary.json',
    'manifest.json',
    'sitemap.xml'
)

$uploadCount = 0
foreach ($fileName in $filesToUpload) {
    $localPath = Join-Path $workDir $fileName
    if (-not (Test-Path $localPath)) {
        Write-Host "SKIP (not found): $fileName" -ForegroundColor Yellow
        continue
    }
    $ftpUri = 'ftp://' + $ftpHost + '/' + $fileName
    Write-Host "Uploading: $fileName ..."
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

# HTTPS verification
Write-Host ""
Write-Host "Verifying via HTTPS..."
Start-Sleep -Seconds 2

$verifyUrls = @(
    @{ Url = 'https://axutongxue.com.cn/'; Check = '阿虚同学的储物间' }
    @{ Url = 'https://axutongxue.com.cn/tools.html'; Check = '阿虚同学的储物间' }
    @{ Url = 'https://axutongxue.com.cn/manifest.json'; Check = '阿虚同学的储物间' }
    @{ Url = 'https://axutongxue.com.cn/llms.txt'; Check = '阿虚同学的储物间' }
    @{ Url = 'https://axutongxue.com.cn/ai-site-summary.json'; Check = '阿虚同学的储物间' }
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
