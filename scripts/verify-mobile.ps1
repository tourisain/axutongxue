$ErrorActionPreference = 'Stop'
$base = 'https://axutongxue.com.cn'
$out = 'd:\axu\scripts\verify-output.txt'
function Log($msg) {
    Add-Content -Path $out -Value $msg -Encoding utf8
}
"" | Out-File -FilePath $out -Encoding utf8

Log "=== Verifying responsive.css on server ==="
$r = Invoke-WebRequest -Uri "$base/css/responsive.css?v=20260702060734" -UseBasicParsing -TimeoutSec 20
$c = $r.Content
Log "Status: $($r.StatusCode), Length: $($c.Length)"
Log "Has 768 breakpoint: $($c.Contains('Tablet breakpoint (768px)'))"
Log "Has 36px touch target: $($c.Contains('min-height: 36px'))"
$hasFw = $c.Contains('min(280px, calc(100vw - 20px')
Log "Has findwindow mobile width: $hasFw"
$hasDm = $c.Contains('.darkmode-toggle {') -and $c.Contains('top: 6px')
Log "Has darkmode-toggle 768: $hasDm"

Log ""
Log "=== Verifying style.css 768 media block (fixed) ==="
$r2 = Invoke-WebRequest -Uri "$base/css/style.css?v=20260702060734" -UseBasicParsing -TimeoutSec 20
$c2 = $r2.Content
$idx = $c2.IndexOf('@media (max-width: 768px)')
Log "Status: $($r2.StatusCode), Length: $($c2.Length)"
Log "768 media block index: $idx"
if ($idx -ge 0) {
    $len = [Math]::Min(450, $c2.Length - $idx)
    $snippet = $c2.Substring($idx, $len)
    Log "--- 768 block snippet ---"
    Log $snippet
    Log "--- end snippet ---"
    $sub = $c2.Substring($idx, $len)
    $hasLi = $sub.Contains('li {')
    Log "Has 'li {' selector (fixed): $hasLi"
}

Log ""
Log "=== Verifying viewport-fit=cover on content pages ==="
foreach ($p in @('index.html','scenes.html','tools.html','updates.html','reply.html')) {
    try {
        $rp = Invoke-WebRequest -Uri "$base/$p" -UseBasicParsing -TimeoutSec 20
        $has = $rp.Content.Contains('viewport-fit=cover')
        Log "$p : viewport-fit=cover = $has"
    } catch {
        Log "$p : ERROR $($_.Exception.Message)"
    }
}
Log ""
Log "=== Done ==="
