$ErrorActionPreference = 'Stop'
$base = 'https://axutongxue.com.cn'
$out = 'd:\axu\scripts\bing-favicon-check.txt'
function Log($msg) { Add-Content -Path $out -Value $msg -Encoding utf8 }
"" | Out-File -FilePath $out -Encoding utf8

Log "=== Bing Favicon Diagnostic Check ==="
Log "Time: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Log ""

# 1. Check favicon file accessibility on server
Log "=== 1. Favicon files HTTP accessibility ==="
$files = @(
    '/favicon.ico',
    '/favicon-48.png',
    '/favicon-96.png',
    '/favicon-192.png',
    '/favicon-512.png',
    '/apple-touch-icon.png',
    '/manifest.json',
    '/robots.txt'
)
foreach ($f in $files) {
    try {
        $r = Invoke-WebRequest -Uri "$base$f" -UseBasicParsing -TimeoutSec 15 -Method Head
        Log ("{0,-25} Status={1} Type={2} Len={3}" -f $f, $r.StatusCode, $r.Headers['Content-Type'], $r.Headers['Content-Length'])
    } catch {
        Log ("{0,-25} ERROR: {1}" -f $f, $_.Exception.Message)
    }
}
Log ""

# 2. Check HTML favicon configuration
Log "=== 2. HTML favicon link tags ==="
$r = Invoke-WebRequest -Uri "$base/index.html" -UseBasicParsing -TimeoutSec 20
$html = $r.Content
$matches = [regex]::Matches($html, '<link[^>]*(?:icon|manifest|apple|touch)[^>]*>', 'IgnoreCase')
foreach ($m in $matches) {
    Log $m.Value
}
Log ""

# 3. Check JSON-LD logo configuration
Log "=== 3. JSON-LD logo / Organization info ==="
$ldMatches = [regex]::Matches($html, '<script[^>]*application/ld\+json[^>]*>(.*?)</script>', 'Singleline')
foreach ($m in $ldMatches) {
    if ($m.Groups[1].Value -match 'logo|Organization') {
        $json = $m.Groups[1].Value.Trim()
        if ($json.Length -gt 400) { $json = $json.Substring(0, 400) + '...' }
        Log $json
        Log "---"
    }
}
Log ""

# 4. Check Bingbot-specific robots rules
Log "=== 4. Bingbot robots.txt rules ==="
$rb = Invoke-WebRequest -Uri "$base/robots.txt" -UseBasicParsing -TimeoutSec 10
$lines = $rb.Content -split "`n"
$bingSection = $false
foreach ($line in $lines) {
    if ($line -match 'Bingbot') { $bingSection = $true }
    elseif ($line -match '^User-agent:' -and $bingSection) { break }
    if ($bingSection) { Log $line.TrimEnd() }
}
Log ""

# 5. Check sitemap lastmod (Bing prefers fresh sitemaps)
Log "=== 5. Sitemap status ==="
try {
    $sm = Invoke-WebRequest -Uri "$base/sitemap.xml" -UseBasicParsing -TimeoutSec 15
    $hasLastmod = $sm.Content -match '<lastmod>'
    if ($hasLastmod) {
        $firstMod = [regex]::Match($sm.Content, '<lastmod>([^<]+)</lastmod>')
        Log "Sitemap present, Status=$($sm.StatusCode), first lastmod=$($firstMod.Groups[1].Value)"
    } else {
        Log "Sitemap present, Status=$($sm.StatusCode), but NO lastmod tags"
    }
} catch {
    Log "Sitemap ERROR: $($_.Exception.Message)"
}
Log ""

# 6. Check Content-Type for favicon.ico specifically (common Bing requirement)
Log "=== 6. favicon.ico Content-Type check ==="
try {
    $wc = New-Object System.Net.WebClient
    $bytes = $wc.DownloadData("$base/favicon.ico")
    Log "Status: downloaded $($bytes.Length) bytes"
    Log "Content-Type: $($wc.ResponseHeaders['Content-Type'])"
    $head = $bytes[0..([Math]::Min(19, $bytes.Length-1))]
    $hex = ($head | ForEach-Object { $_.ToString('X2') }) -join ' '
    Log "First 20 bytes (hex): $hex"
    if ($hex.StartsWith('00 00 01 00')) { Log "Magic bytes: VALID .ICO file format" }
    elseif ($hex.StartsWith('89 50 4E 47')) { Log "Magic bytes: PNG file disguised as .ICO - Bing may reject" }
    else { Log "Magic bytes: UNKNOWN format - Bing may reject" }
    # Bing size recommendation: favicon.ico should be < 10KB
    if ($bytes.Length -gt 10240) {
        Log "WARNING: favicon.ico is $($bytes.Length) bytes - exceeds Bing's 10KB recommendation"
    } else {
        Log "OK: favicon.ico size within Bing's 10KB recommendation"
    }
} catch {
    Log "ERROR: $($_.Exception.Message)"
}
Log ""
Log "=== Done ==="
