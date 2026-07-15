$ErrorActionPreference = 'Stop'
$workDir = 'D:\axu'
$ftpHost = '43.153.150.136'
$ftpUser = 'axutongxue'
$ftpPassFile = Join-Path $PSScriptRoot 'ftp-pass.txt'
$ftpPass = (Get-Content $ftpPassFile -Raw -Encoding UTF8).Trim()

$filesToUpload = @(
    'index.html',
    'ai-writing-tools.html',
    'ebook-search-guide.html',
    'free-design-resources.html',
    'study-resources.html',
    'bt-search-guide.html',
    'stats.html',
    'sitemap.xml',
    'llms.txt',
    'js\site-metrics.js',
    'js\sw.js',
    'js\idle-effects.js'
)

$uploadCount = 0
foreach ($fileName in $filesToUpload) {
    $localPath = Join-Path $workDir $fileName
    if (-not (Test-Path $localPath)) {
        Write-Host "SKIP: $fileName" -ForegroundColor Yellow
        continue
    }
    $ftpPath = '/' + ($fileName -replace '\\', '/')
    $ftpUri = 'ftp://' + $ftpHost + $ftpPath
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
Write-Host ("Upload: $uploadCount / " + $filesToUpload.Count) -ForegroundColor Cyan

Write-Host ""
Write-Host "Verifying..."
Start-Sleep -Seconds 2

$checks = @(
    @{ Url = 'https://axutongxue.com.cn/ai-writing-tools.html'; Check = 'axutongxue' },
    @{ Url = 'https://axutongxue.com.cn/ebook-search-guide.html'; Check = 'axutongxue' },
    @{ Url = 'https://axutongxue.com.cn/free-design-resources.html'; Check = 'axutongxue' },
    @{ Url = 'https://axutongxue.com.cn/study-resources.html'; Check = 'axutongxue' },
    @{ Url = 'https://axutongxue.com.cn/bt-search-guide.html'; Check = 'axutongxue' },
    @{ Url = 'https://axutongxue.com.cn/stats.html'; Check = 'dashboard' },
    @{ Url = 'https://axutongxue.com.cn/js/sw.js'; Check = 'CACHE_VERSION' },
    @{ Url = 'https://axutongxue.com.cn/sitemap.xml'; Check = 'ai-writing-tools' }
)

foreach ($v in $checks) {
    try {
        $wc = New-Object System.Net.WebClient
        $wc.Proxy = $null
        $content = $wc.DownloadString($v.Url)
        $wc.Dispose()
        if ($content -match [regex]::Escape($v.Check)) {
            Write-Host ("PASS: " + $v.Url) -ForegroundColor Green
        } else {
            Write-Host ("WARN: " + $v.Url) -ForegroundColor Yellow
        }
    } catch {
        Write-Host ("FAIL: " + $v.Url) -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "IndexNow submission..."
$base = 'https://axutongxue.com.cn'
$indexNowKey = 'axu-seo-2026'
$urls = @(
    "$base/",
    "$base/ai-writing-tools.html",
    "$base/ebook-search-guide.html",
    "$base/free-design-resources.html",
    "$base/study-resources.html",
    "$base/bt-search-guide.html"
)

$payload = @{
    host = 'axutongxue.com.cn'
    key = $indexNowKey
    keyLocation = "$base/$indexNowKey.txt"
    urlList = $urls
} | ConvertTo-Json

$endpoints = @(
    'https://api.indexnow.org/indexnow',
    'https://www.bing.com/indexnow'
)

foreach ($ep in $endpoints) {
    try {
        $resp = Invoke-WebRequest -Uri $ep -Method Post -Body $payload -ContentType 'application/json; charset=utf-8' -TimeoutSec 20 -UseBasicParsing
        Write-Host ("$ep : HTTP " + $resp.StatusCode) -ForegroundColor Green
    } catch {
        Write-Host ("$ep : " + $_.Exception.Message) -ForegroundColor Red
    }
}
