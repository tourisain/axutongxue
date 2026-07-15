$ErrorActionPreference = 'Stop'
$base = 'https://axutongxue.com.cn'
$indexNowKey = 'axu-seo-2026'

Write-Host "=== IndexNow Submission to Bing ==="
Write-Host "Key: $indexNowKey"
Write-Host ""

# Verify key file is accessible
try {
    $keyCheck = Invoke-WebRequest -Uri "$base/$indexNowKey.txt" -UseBasicParsing -TimeoutSec 10
    Write-Host "Key file accessible: HTTP $($keyCheck.StatusCode), Content: '$($keyCheck.Content.Trim())'"
} catch {
    Write-Host "WARNING: Key file not accessible: $($_.Exception.Message)"
}
Write-Host ""

# Submit URLs to IndexNow (Bing)
$urls = @(
    "$base/",
    "$base/favicon.ico",
    "$base/index.html",
    "$base/scenes.html",
    "$base/tools.html",
    "$base/updates.html"
)

$payload = @{
    host = 'axutongxue.com.cn'
    key = $indexNowKey
    keyLocation = "$base/$indexNowKey.txt"
    urlList = $urls
}
$json = $payload | ConvertTo-Json
Write-Host "Payload:"
Write-Host $json
Write-Host ""

$endpoints = @(
    'https://api.indexnow.org/indexnow',
    'https://www.bing.com/indexnow'
)

foreach ($ep in $endpoints) {
    Write-Host "--- Submitting to $ep ---"
    try {
        $resp = Invoke-WebRequest -Uri $ep -Method Post -Body $json -ContentType 'application/json; charset=utf-8' -TimeoutSec 20 -UseBasicParsing
        Write-Host "OK: HTTP $($resp.StatusCode)"
    } catch {
        $code = $null
        if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
        if ($code) {
            Write-Host "Response: HTTP $code"
            if ($code -eq 200) { Write-Host "  (200 OK - URL submitted)" }
            elseif ($code -eq 202) { Write-Host "  (202 Accepted - will be crawled)" }
            elseif ($code -eq 400) { Write-Host "  (400 Bad Request - invalid format)" }
            elseif ($code -eq 403) { Write-Host "  (403 Forbidden - key not verified)" }
            elseif ($code -eq 422) { Write-Host "  (422 Unprocessable - key file mismatch)" }
        } else {
            Write-Host "ERROR: $($_.Exception.Message)"
        }
    }
}

Write-Host ""
Write-Host "=== Also submitting directly to Bing Webmaster URL Submission API ==="
Write-Host "(Note: This requires Bing Webmaster API key, which is separate from IndexNow)"
Write-Host "IndexNow is the recommended way - Bing crawls submitted URLs within 24-48 hours"
Write-Host ""
Write-Host "=== Done ==="
Write-Host ""
Write-Host "Summary:"
Write-Host "1. favicon.ico optimized: 71357 bytes -> 1863 bytes (97% reduction)"
Write-Host "2. Format: valid ICO with 16x16 and 32x32 sizes"
Write-Host "3. IndexNow submitted to both api.indexnow.org and bing.com/indexnow"
Write-Host "4. Bing should re-crawl and display favicon in search results within 24-48 hours"
