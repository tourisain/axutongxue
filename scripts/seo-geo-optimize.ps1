$ErrorActionPreference = 'Continue'
$workDir = 'D:\axu'
$logDir = Join-Path $workDir 'logs'
$today = Get-Date -Format 'yyyy-MM-dd'
$todayIso = $today + 'T00:00:00+08:00'
$logFile = Join-Path $logDir ('seo-geo-' + $today + '.log')

if (-not (Test-Path $logDir)) {
    New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}

function Write-Log {
    param(
        [string]$Message,
        [string]$Level = 'INFO'
    )
    $timestamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
    $logMsg = '[' + $timestamp + '] [' + $Level + '] ' + $Message
    Add-Content -Path $logFile -Value $logMsg -Encoding UTF8
    switch ($Level) {
        'ERROR' { Write-Host $logMsg -ForegroundColor Red }
        'WARN'  { Write-Host $logMsg -ForegroundColor Yellow }
        'OK'    { Write-Host $logMsg -ForegroundColor Green }
        default { Write-Host $logMsg }
    }
}

$modifiedFiles = @()
$changed = $false

Write-Log '========== SEO/GEO Auto Optimization Start =========='
Write-Log ('Working Dir: ' + $workDir)
Write-Log ('Date: ' + $today)

# 1. Update sitemap.xml
Write-Log '[1/9] Updating sitemap.xml...'
$sitemapPath = Join-Path $workDir 'sitemap.xml'
try {
    $sitemapContent = Get-Content $sitemapPath -Raw -Encoding UTF8
    $sitemapOriginal = $sitemapContent
    $sitemapContent = $sitemapContent -replace '<lastmod>\d{4}-\d{2}-\d{2}</lastmod>', ('<lastmod>' + $today + '</lastmod>')
    if ($sitemapContent -ne $sitemapOriginal) {
        Set-Content -Path $sitemapPath -Value $sitemapContent -Encoding UTF8 -NoNewline
        $modifiedFiles += $sitemapPath
        $changed = $true
        Write-Log ('sitemap.xml lastmod updated to ' + $today) 'OK'
    } else {
        Write-Log 'sitemap.xml already up to date'
    }
} catch {
    Write-Log ('sitemap.xml update failed: ' + $_.Exception.Message) 'ERROR'
}

# 2. Update llms.txt - match date after full-width colon (U+FF1A) without embedding Chinese chars
Write-Log '[2/9] Updating llms.txt...'
$llmsPath = Join-Path $workDir 'llms.txt'
try {
    $llmsContent = Get-Content $llmsPath -Raw -Encoding UTF8
    $llmsOriginal = $llmsContent
    $fwc = [char]0xFF1A
    $llmsContent = [regex]::Replace($llmsContent, "$fwc\s*\d{4}-\d{2}-\d{2}", ($fwc + $today))
    if ($llmsContent -ne $llmsOriginal) {
        Set-Content -Path $llmsPath -Value $llmsContent -Encoding UTF8 -NoNewline
        $modifiedFiles += $llmsPath
        $changed = $true
        Write-Log ('llms.txt updated to ' + $today) 'OK'
    } else {
        Write-Log 'llms.txt already up to date'
    }
} catch {
    Write-Log ('llms.txt update failed: ' + $_.Exception.Message) 'ERROR'
}

# 3. Update ai-site-summary.json
Write-Log '[3/9] Updating ai-site-summary.json...'
$aiSummaryPath = Join-Path $workDir 'ai-site-summary.json'
try {
    $aiSummary = Get-Content $aiSummaryPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $originalUpdated = $aiSummary.updated
    if ($originalUpdated -ne $today) {
        $aiSummary.updated = $today
        $aiSummary | ConvertTo-Json -Depth 10 | Set-Content -Path $aiSummaryPath -Encoding UTF8 -NoNewline
        $modifiedFiles += $aiSummaryPath
        $changed = $true
        Write-Log ('ai-site-summary.json updated to ' + $today) 'OK'
    } else {
        Write-Log 'ai-site-summary.json already up to date'
    }
} catch {
    Write-Log ('ai-site-summary.json update failed: ' + $_.Exception.Message) 'ERROR'
}

# 4. Update index.html dates and cache-bust versions
Write-Log '[4/9] Updating index.html dates and asset versions...'
$indexPath = Join-Path $workDir 'index.html'
try {
    $indexContent = Get-Content $indexPath -Raw -Encoding UTF8
    $indexOriginal = $indexContent

    $indexContent = $indexContent -replace '"dateModified":"\d{4}-\d{2}-\d{2}"', ('"dateModified":"' + $today + '"')
    $indexContent = $indexContent -replace 'content="[^"]*" property="og:updated_time"', ('content="' + $todayIso + '" property="og:updated_time"')
    $indexContent = $indexContent -replace 'property="og:updated_time" content="[^"]*"', ('property="og:updated_time" content="' + $todayIso + '"')

    $versionTag = Get-Date -Format 'yyyyMMddHHmmss'
    $indexContent = $indexContent -replace 'css/style\.css\?v=\d+', ('css/style.css?v=' + $versionTag)
    $indexContent = $indexContent -replace 'css/responsive\.css\?v=\d+', ('css/responsive.css?v=' + $versionTag)
    $indexContent = $indexContent -replace 'js/site-metrics\.js\?v=\d+', ('js/site-metrics.js?v=' + $versionTag)

    if ($indexContent -ne $indexOriginal) {
        Set-Content -Path $indexPath -Value $indexContent -Encoding UTF8 -NoNewline
        if ($modifiedFiles -notcontains $indexPath) {
            $modifiedFiles += $indexPath
        }
        $changed = $true
        Write-Log ('index.html updated, version tag v=' + $versionTag) 'OK'
    } else {
        Write-Log 'index.html already up to date'
    }
} catch {
    Write-Log ('index.html update failed: ' + $_.Exception.Message) 'ERROR'
}

# 5. Validate JSON/XML file formats
Write-Log '[5/9] Validating file formats...'
$validCount = 0
$invalidCount = 0
$filesToValidate = @(
    (Join-Path $workDir 'manifest.json'),
    $aiSummaryPath,
    $sitemapPath
)
foreach ($filePath in $filesToValidate) {
    $fileName = Split-Path $filePath -Leaf
    try {
        if ($filePath.EndsWith('.json')) {
            Get-Content $filePath -Raw -Encoding UTF8 | ConvertFrom-Json | Out-Null
        } elseif ($filePath.EndsWith('.xml')) {
            [xml](Get-Content $filePath -Raw -Encoding UTF8) | Out-Null
        }
        Write-Log ($fileName + ' format valid') 'OK'
        $validCount++
    } catch {
        Write-Log ($fileName + ' format INVALID: ' + $_.Exception.Message) 'ERROR'
        $invalidCount++
    }
}
Write-Log ('Validation: ' + $validCount + ' valid, ' + $invalidCount + ' invalid')

# 6. External link spot check
Write-Log '[6/9] Checking external links (10 random samples)...'
$deadLinks = @()
$checkedCount = 0
try {
    $html = Get-Content $indexPath -Raw -Encoding UTF8
    $linkPattern = 'href="(https?://[^"]+)"'
    $matches = [regex]::Matches($html, $linkPattern, [System.Text.RegularExpressions.RegexOptions]::IgnoreCase)
    $allLinks = @()
    foreach ($m in $matches) {
        $url = $m.Groups[1].Value
        if ($url -notlike '*axutongxue*' -and $url -notlike '#') {
            $allLinks += $url
        }
    }
    if ($allLinks.Count -gt 0) {
        $sampleCount = [Math]::Min(10, $allLinks.Count)
        $links = $allLinks | Get-Random -Count $sampleCount
        foreach ($link in $links) {
            try {
                $response = Invoke-WebRequest -Uri $link -Method Get -TimeoutSec 8 -UseBasicParsing -MaximumRedirection 3
                if ($response.StatusCode -ge 400) {
                    $deadLinks += $link
                    Write-Log ('  Bad link (' + $response.StatusCode + '): ' + $link) 'WARN'
                }
                $checkedCount++
                Start-Sleep -Milliseconds 300
            } catch {
                $checkedCount++
            }
        }
    }
    Write-Log ('Link check: ' + $checkedCount + ' checked, ' + $deadLinks.Count + ' bad') 'OK'
} catch {
    Write-Log ('Link check error: ' + $_.Exception.Message) 'ERROR'
}

# 7. IndexNow submission
Write-Log '[7/9] Submitting to IndexNow...'
$indexNowKey = 'axu-seo-2026'
$keyFilePath = Join-Path $workDir ($indexNowKey + '.txt')
try {
    if (-not (Test-Path $keyFilePath)) {
        # Use .NET to avoid UTF-8 BOM (PS5 Set-Content -Encoding UTF8 adds BOM, breaks IndexNow key validation)
        [System.IO.File]::WriteAllText($keyFilePath, $indexNowKey, (New-Object System.Text.UTF8Encoding($false)))
        $modifiedFiles += $keyFilePath
        $changed = $true
        Write-Log ('IndexNow key file created: ' + $indexNowKey + '.txt')
    } else {
        # Check and remove BOM if present (older scripts may have created with BOM)
        $keyBytes = [System.IO.File]::ReadAllBytes($keyFilePath)
        if ($keyBytes.Length -ge 3 -and $keyBytes[0] -eq 0xEF -and $keyBytes[1] -eq 0xBB -and $keyBytes[2] -eq 0xBF) {
            [System.IO.File]::WriteAllText($keyFilePath, $indexNowKey, (New-Object System.Text.UTF8Encoding($false)))
            $modifiedFiles += $keyFilePath
            $changed = $true
            Write-Log 'IndexNow key file BOM removed'
        } else {
            Write-Log 'IndexNow key file exists'
        }
    }

    $urls = @(
        'https://axutongxue.com.cn/',
        'https://axutongxue.com.cn/tools.html',
        'https://axutongxue.com.cn/scenes.html',
        'https://axutongxue.com.cn/updates.html',
        'https://axutongxue.com.cn/reply.html',
        'https://axutongxue.com.cn/ai-writing-tools.html',
        'https://axutongxue.com.cn/ebook-search-guide.html',
        'https://axutongxue.com.cn/free-design-resources.html',
        'https://axutongxue.com.cn/study-resources.html',
        'https://axutongxue.com.cn/bt-search-guide.html',
        'https://axutongxue.com.cn/sitemap.xml'
    )

    $payload = @{
        host = 'axutongxue.com.cn'
        key = $indexNowKey
        keyLocation = 'https://axutongxue.com.cn/' + $indexNowKey + '.txt'
        urlList = $urls
    }
    $indexNowPayload = $payload | ConvertTo-Json

    $endpoints = @(
        'https://api.indexnow.org/indexnow',
        'https://www.bing.com/indexnow'
    )

    foreach ($endpoint in $endpoints) {
        try {
            $response = Invoke-WebRequest -Uri $endpoint -Method Post -Body $indexNowPayload -ContentType 'application/json; charset=utf-8' -TimeoutSec 15 -UseBasicParsing
            Write-Log ('IndexNow to ' + $endpoint + ': HTTP ' + $response.StatusCode) 'OK'
        } catch {
            $statusCode = 0
            try { $statusCode = $_.Exception.Response.StatusCode.value__ } catch {}
            if ($statusCode -eq 200 -or $statusCode -eq 202) {
                Write-Log ('IndexNow to ' + $endpoint + ': HTTP ' + $statusCode) 'OK'
            } elseif ($statusCode -ne 0) {
                Write-Log ('IndexNow to ' + $endpoint + ': HTTP ' + $statusCode) 'WARN'
            } else {
                Write-Log ('IndexNow to ' + $endpoint + ': ' + $_.Exception.Message) 'WARN'
            }
        }
    }
} catch {
    Write-Log ('IndexNow error: ' + $_.Exception.Message) 'ERROR'
}

# 8. Check robots.txt for Sitemap directive
Write-Log '[8/9] Checking robots.txt...'
$robotsPath = Join-Path $workDir 'robots.txt'
try {
    $robotsContent = Get-Content $robotsPath -Raw -Encoding UTF8
    if ($robotsContent -notmatch 'Sitemap:') {
        $robotsContent = $robotsContent.TrimEnd() + "`nSitemap: https://axutongxue.com.cn/sitemap.xml`n"
        Set-Content -Path $robotsPath -Value $robotsContent -Encoding UTF8 -NoNewline
        $modifiedFiles += $robotsPath
        $changed = $true
        Write-Log 'robots.txt: added Sitemap directive' 'OK'
    } else {
        Write-Log 'robots.txt: Sitemap directive present'
    }
} catch {
    Write-Log ('robots.txt check failed: ' + $_.Exception.Message) 'ERROR'
}

# 9. Brand keyword check (ensure "阿虚同学的储物间" is present in key files)
Write-Log '[9/10] Checking brand keyword presence...'
$brandKeyword = '阿虚同学的储物间'
$brandCheckFiles = @(
    @{ Path = (Join-Path $workDir 'index.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'tools.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'scenes.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'updates.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'reply.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'ai-writing-tools.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'ebook-search-guide.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'free-design-resources.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'study-resources.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'bt-search-guide.html'); Required = $true },
    @{ Path = (Join-Path $workDir 'llms.txt'); Required = $true },
    @{ Path = (Join-Path $workDir 'ai-site-summary.json'); Required = $true },
    @{ Path = (Join-Path $workDir 'manifest.json'); Required = $true }
)
$brandMissingCount = 0
foreach ($bf in $brandCheckFiles) {
    $fileName = Split-Path $bf.Path -Leaf
    if (-not (Test-Path $bf.Path)) {
        Write-Log ($fileName + ' not found, skip brand check') 'WARN'
        continue
    }
    $content = Get-Content $bf.Path -Raw -Encoding UTF8
    if ($content -notmatch [regex]::Escape($brandKeyword)) {
        Write-Log ($fileName + ' MISSING brand keyword: ' + $brandKeyword) 'ERROR'
        $brandMissingCount++
    } else {
        Write-Log ($fileName + ' brand keyword present') 'OK'
    }
}
if ($brandMissingCount -gt 0) {
    Write-Log ($brandMissingCount + ' file(s) missing brand keyword - manual review required') 'WARN'
}

# 10. FTP upload
Write-Log '[10/10] Uploading modified files via FTP...'
if ($changed -and $modifiedFiles.Count -gt 0) {
    try {
        $ftpHost = '43.153.150.136'
        $ftpUser = 'axutongxue'
        $ftpPassFile = Join-Path $PSScriptRoot 'ftp-pass.txt'
        $ftpPass = (Get-Content $ftpPassFile -Raw -Encoding UTF8).Trim()
        $uploadCount = 0

        foreach ($localPath in $modifiedFiles) {
            if (-not (Test-Path $localPath)) { continue }
            $relativePath = $localPath.Substring($workDir.Length).Replace('\', '/')
            if (-not $relativePath.StartsWith('/')) { $relativePath = '/' + $relativePath }
            $ftpUri = 'ftp://' + $ftpHost + $relativePath

            Write-Log ('Uploading: ' + $relativePath)
            $wc = New-Object System.Net.WebClient
            $wc.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
            $wc.Proxy = $null
            try {
                $wc.UploadFile($ftpUri, $localPath)
                $uploadCount++
                Write-Log '  Upload OK' 'OK'
            } catch {
                Write-Log ('  Upload FAILED: ' + $_.Exception.Message) 'ERROR'
            } finally {
                $wc.Dispose()
            }
        }
        Write-Log ('FTP complete: ' + $uploadCount + ' / ' + $modifiedFiles.Count + ' files uploaded') 'OK'
    } catch {
        Write-Log ('FTP error: ' + $_.Exception.Message) 'ERROR'
    }
} else {
    Write-Log 'No files modified, skipping FTP upload'
}

Write-Log ''
Write-Log '========== SEO/GEO Optimization Complete =========='
Write-Log ('Files modified: ' + $modifiedFiles.Count)
Write-Log ('Bad links: ' + $deadLinks.Count)
Write-Log ('Log file: ' + $logFile)

if ($deadLinks.Count -gt 0) {
    Write-Log '' 'WARN'
    Write-Log 'Links needing manual review:' 'WARN'
    $deadLinks | Select-Object -Unique | ForEach-Object { Write-Log ('  - ' + $_) 'WARN' }
}

exit 0