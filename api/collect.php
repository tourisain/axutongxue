<?php
// 事件收集接口 - 接收前端上报的统计数据
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Methods: POST, OPTIONS');

// CORS 校验
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, ALLOWED_ORIGINS)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'method_not_allowed']);
    exit;
}

// 确保数据目录存在
if (!is_dir(DATA_DIR)) {
    @mkdir(DATA_DIR, 0755, true);
}
if (!is_writable(DATA_DIR)) {
    http_response_code(500);
    echo json_encode(['error' => 'data_dir_not_writable']);
    exit;
}

// 速率限制（基于 IP 哈希 + 分钟键）
$clientIp = getClientIp();
$ipHash = hash('sha256', $clientIp . 'axu-salt');
$rateKey = DATA_DIR . '/.rate-' . date('YmdHi') . '-' . substr($ipHash, 0, 12);
$rateCount = (int) @file_get_contents($rateKey);
if ($rateCount >= RATE_LIMIT_PER_MINUTE) {
    http_response_code(429);
    echo json_encode(['error' => 'rate_limited']);
    exit;
}
@file_put_contents($rateKey, $rateCount + 1);

// 当日事件数限制
$dailyFile = DATA_DIR . '/events-' . date('Ymd') . '.jsonl';
$dailyCount = file_exists($dailyFile) ? count(file($dailyFile, FILE_IGNORE_NEW_LINES)) : 0;
if ($dailyCount >= MAX_DAILY_EVENTS) {
    http_response_code(429);
    echo json_encode(['error' => 'daily_limit_reached']);
    exit;
}

// 读取请求体
$raw = file_get_contents('php://input');
$payload = json_decode($raw, true);
if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['error' => 'invalid_json']);
    exit;
}

// 支持批量上报（events 数组）或单事件
$events = $payload['events'] ?? null;
if (!is_array($events)) {
    // 单事件模式
    $events = [$payload];
}

$today = date('Ymd');
// 使用 .jsonl 扩展名（服务器对 .json 文件有写入限制，.jsonl 可正常 FILE_APPEND）
$summaryFile = DATA_DIR . '/summary-' . $today . '.jsonl';

// 加载当日汇总
$summary = loadSummary($summaryFile);

$processed = 0;
$visitorHash = $ipHash; // 用 IP 哈希做 UV 去重

foreach ($events as $event) {
    if (!is_array($event) || empty($event['type'])) continue;

    $type = $event['type'];
    $allowedTypes = ['pageview', 'search', 'click_outbound', 'darkmode_toggle', 'performance', 'error', 'engagement'];
    if (!in_array($type, $allowedTypes)) continue;

    $record = [
        'ts' => $event['ts'] ?? round(microtime(true) * 1000),
        'type' => $type,
        'path' => sanitizePath($event['path'] ?? ''),
        'ref' => sanitizeRef($event['ref'] ?? ''),
        'dev' => sanitizeDevice($event['dev'] ?? 'unknown'),
        'lang' => substr($event['lang'] ?? '', 0, 10),
        'vh' => $visitorHash,
        'data' => sanitizeData($event['data'] ?? null, $type)
    ];

    // 追加到事件流
    $line = json_encode($record, JSON_UNESCAPED_UNICODE);
    file_put_contents($dailyFile, $line . "\n", FILE_APPEND | LOCK_EX);
    $processed++;

    // 更新汇总
    updateSummary($summary, $record);
}

// 保存汇总
saveSummary($summaryFile, $summary);

echo json_encode(['status' => 'ok', 'processed' => $processed]);

// ===== 辅助函数 =====

function getClientIp() {
    $keys = ['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'REMOTE_ADDR'];
    foreach ($keys as $key) {
        if (!empty($_SERVER[$key])) {
            $ip = trim(explode(',', $_SERVER[$key])[0]);
            if (filter_var($ip, FILTER_VALIDATE_IP)) return $ip;
        }
    }
    return '0.0.0.0';
}

function sanitizePath($p) {
    $p = (string) $p;
    if (strlen($p) > 500) $p = substr($p, 0, 500);
    // 只保留路径部分，去掉协议和域名
    if (preg_match('#https?://[^/]+#', $p)) {
        $p = preg_replace('#https?://[^/]+#', '', $p);
    }
    return $p ?: '/';
}

function sanitizeRef($r) {
    $r = (string) $r;
    if (strlen($r) > 500) $r = substr($r, 0, 500);
    return $r;
}

function sanitizeDevice($d) {
    $allowed = ['mobile', 'tablet', 'desktop', 'unknown'];
    return in_array($d, $allowed) ? $d : 'unknown';
}

function sanitizeData($data, $type) {
    if (!is_array($data)) return [];
    $clean = [];
    switch ($type) {
        case 'search':
            $clean['q'] = mb_substr((string)($data['q'] ?? ''), 0, 100);
            break;
        case 'click_outbound':
            $clean['url'] = mb_substr((string)($data['url'] ?? ''), 0, 300);
            break;
        case 'darkmode_toggle':
            $clean['to'] = ($data['to'] === 'dark') ? 'dark' : 'light';
            break;
        case 'performance':
            $clean['lcp'] = isset($data['lcp']) ? max(0, min(10000, (int)$data['lcp'])) : null;
            $clean['fid'] = isset($data['fid']) ? max(0, min(5000, (int)$data['fid'])) : null;
            $clean['cls'] = isset($data['cls']) ? max(0, min(1, (float)$data['cls'])) : null;
            $clean['duration'] = isset($data['duration']) ? max(0, min(3600000, (int)$data['duration'])) : null;
            $clean['depth'] = isset($data['depth']) ? max(0, min(100, (int)$data['depth'])) : null;
            break;
        case 'error':
            $clean['msg'] = mb_substr((string)($data['msg'] ?? ''), 0, 500);
            $clean['src'] = mb_substr((string)($data['src'] ?? ''), 0, 200);
            $clean['line'] = isset($data['line']) ? (int)$data['line'] : null;
            break;
        case 'engagement':
            $clean['duration'] = isset($data['duration']) ? max(0, min(3600000, (int)$data['duration'])) : null;
            $clean['depth'] = isset($data['depth']) ? max(0, min(100, (int)$data['depth'])) : null;
            break;
    }
    return $clean;
}

function loadSummary($file) {
    if (file_exists($file)) {
        // JSONL 模式：读取最后一行作为当前 summary
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (!empty($lines)) {
            $data = json_decode(end($lines), true);
            if (is_array($data)) {
                // 兼容旧版：visitors 可能被存成整数，恢复为空数组
                if (!isset($data['visitors']) || !is_array($data['visitors'])) {
                    $data['visitors'] = [];
                }
                // 恢复临时字段
                if (!isset($data['_duration_sum'])) $data['_duration_sum'] = 0;
                if (!isset($data['_duration_count'])) $data['_duration_count'] = 0;
                if (!isset($data['_depth_sum'])) $data['_depth_sum'] = 0;
                if (!isset($data['_depth_count'])) $data['_depth_count'] = 0;
                return $data;
            }
        }
    }
    return [
        'date' => date('Y-m-d'),
        'pv' => 0,
        'uv' => 0,
        'visitors' => [],
        'paths' => [],
        'devices' => ['mobile' => 0, 'tablet' => 0, 'desktop' => 0, 'unknown' => 0],
        'searches' => [],
        'outbound' => [],
        'errors' => 0,
        'darkmode_toggles' => 0,
        'perf_lcp' => [],
        'perf_fid' => [],
        'avg_duration' => 0,
        'avg_depth' => 0,
        '_duration_sum' => 0,
        '_duration_count' => 0,
        '_depth_sum' => 0,
        '_depth_count' => 0
    ];
}

function updateSummary(&$summary, $record) {
    if ($record['type'] === 'pageview') {
        $summary['pv']++;
        $vh = $record['vh'];
        if (!in_array($vh, $summary['visitors'])) {
            $summary['visitors'][] = $vh;
            $summary['uv'] = count($summary['visitors']);
        }
        $path = $record['path'];
        $summary['paths'][$path] = ($summary['paths'][$path] ?? 0) + 1;
        $summary['devices'][$record['dev']] = ($summary['devices'][$record['dev']] ?? 0) + 1;
    }
    if ($record['type'] === 'search' && !empty($record['data']['q'])) {
        $q = $record['data']['q'];
        $summary['searches'][$q] = ($summary['searches'][$q] ?? 0) + 1;
    }
    if ($record['type'] === 'click_outbound' && !empty($record['data']['url'])) {
        $u = $record['data']['url'];
        $summary['outbound'][$u] = ($summary['outbound'][$u] ?? 0) + 1;
    }
    if ($record['type'] === 'error') {
        $summary['errors']++;
    }
    if ($record['type'] === 'darkmode_toggle') {
        $summary['darkmode_toggles']++;
    }
    if ($record['type'] === 'performance' || $record['type'] === 'engagement') {
        $d = $record['data'];
        if (isset($d['lcp']) && $d['lcp']) $summary['perf_lcp'][] = $d['lcp'];
        if (isset($d['fid']) && $d['fid']) $summary['perf_fid'][] = $d['fid'];
        if (isset($d['duration'])) {
            $summary['_duration_sum'] += $d['duration'];
            $summary['_duration_count']++;
            $summary['avg_duration'] = round($summary['_duration_sum'] / $summary['_duration_count']);
        }
        if (isset($d['depth'])) {
            $summary['_depth_sum'] += $d['depth'];
            $summary['_depth_count']++;
            $summary['avg_depth'] = round($summary['_depth_sum'] / max(1, $summary['_depth_count']), 1);
        }
    }
}

function saveSummary($file, $summary) {
    // 移除临时字段
    unset($summary['_duration_sum'], $summary['_duration_count'], $summary['_depth_sum'], $summary['_depth_count']);
    // visitors 保留为数组（UV 数量有限，不会无限增长）；uv 字段单独记录数量
    $summary['uv'] = count($summary['visitors'] ?? []);
    // JSONL 追加模式（服务器宝塔环境不支持覆盖写入，只支持 FILE_APPEND）
    // 使用 .jsonl 扩展名（.json 扩展名被服务器限制写入）
    $line = json_encode($summary, JSON_UNESCAPED_UNICODE) . "\n";
    file_put_contents($file, $line, FILE_APPEND | LOCK_EX);
}
