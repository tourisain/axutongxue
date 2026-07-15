<?php
// 统计查询接口 - 供仪表盘调用，需密钥认证
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

// 密钥校验（支持 query 参数或 header）
$key = $_GET['key'] ?? $_SERVER['HTTP_X_STATS_KEY'] ?? '';
if (!hash_equals(STATS_QUERY_KEY, $key)) {
    http_response_code(401);
    echo json_encode(['error' => 'unauthorized']);
    exit;
}

$action = $_GET['action'] ?? 'summary';
$days = min(30, max(1, (int)($_GET['days'] ?? 1)));

switch ($action) {
    case 'summary':
        echo json_encode(getSummary($days), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        break;
    case 'events':
        echo json_encode(getEvents($days), JSON_UNESCAPED_UNICODE);
        break;
    case 'recent':
        $limit = min(500, max(1, (int)($_GET['limit'] ?? 100)));
        echo json_encode(getRecent($limit), JSON_UNESCAPED_UNICODE);
        break;
    default:
        http_response_code(400);
        echo json_encode(['error' => 'unknown_action']);
}

function getSummary($days) {
    $result = ['days' => [], 'totals' => [
        'pv' => 0, 'uv' => 0, 'errors' => 0, 'darkmode_toggles' => 0,
        'paths' => [], 'devices' => [], 'searches' => [], 'outbound' => [],
        'avg_lcp' => 0, 'avg_fid' => 0, 'avg_duration' => 0, 'avg_depth' => 0
    ]];
    $allLcp = []; $allFid = []; $allDur = []; $allDepth = [];
    for ($i = 0; $i < $days; $i++) {
        $date = date('Ymd', strtotime("-$i days"));
        // 使用 .jsonl 扩展名（与 collect.php 一致，服务器对 .json 有写入限制）
        $file = DATA_DIR . '/summary-' . $date . '.jsonl';
        if (!file_exists($file)) continue;
        // JSONL 模式：summary 文件为追加写入的多行快照，取最后一行作为当日最终状态
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        if (empty($lines)) continue;
        $data = json_decode(end($lines), true);
        if (!is_array($data)) continue;
        $result['days'][] = $data;
        $result['totals']['pv'] += $data['pv'] ?? 0;
        $result['totals']['uv'] += $data['uv'] ?? 0;
        $result['totals']['errors'] += $data['errors'] ?? 0;
        $result['totals']['darkmode_toggles'] += $data['darkmode_toggles'] ?? 0;
        // 合并路径/设备/搜索/外链
        foreach (['paths', 'devices', 'searches', 'outbound'] as $field) {
            if (!isset($data[$field])) continue;
            foreach ($data[$field] as $k => $v) {
                $result['totals'][$field][$k] = ($result['totals'][$field][$k] ?? 0) + $v;
            }
        }
        if (!empty($data['perf_lcp'])) $allLcp = array_merge($allLcp, $data['perf_lcp']);
        if (!empty($data['perf_fid'])) $allFid = array_merge($allFid, $data['perf_fid']);
        if (!empty($data['avg_duration'])) $allDur[] = $data['avg_duration'];
        if (!empty($data['avg_depth'])) $allDepth[] = $data['avg_depth'];
    }
    if ($allLcp) $result['totals']['avg_lcp'] = round(array_sum($allLcp) / count($allLcp));
    if ($allFid) $result['totals']['avg_fid'] = round(array_sum($allFid) / count($allFid));
    if ($allDur) $result['totals']['avg_duration'] = round(array_sum($allDur) / count($allDur));
    if ($allDepth) $result['totals']['avg_depth'] = round(array_sum($allDepth) / count($allDepth), 1);
    // 排序热门路径/搜索/外链
    arsort($result['totals']['paths']);
    arsort($result['totals']['searches']);
    arsort($result['totals']['outbound']);
    $result['totals']['paths'] = array_slice($result['totals']['paths'], 0, 20, true);
    $result['totals']['searches'] = array_slice($result['totals']['searches'], 0, 20, true);
    $result['totals']['outbound'] = array_slice($result['totals']['outbound'], 0, 20, true);
    return $result;
}

function getEvents($days) {
    $events = [];
    for ($i = 0; $i < $days; $i++) {
        $date = date('Ymd', strtotime("-$i days"));
        $file = DATA_DIR . '/events-' . $date . '.jsonl';
        if (!file_exists($file)) continue;
        $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            $events[] = json_decode($line, true);
        }
    }
    return $events;
}

function getRecent($limit) {
    $today = date('Ymd');
    $file = DATA_DIR . '/events-' . $today . '.jsonl';
    if (!file_exists($file)) return [];
    $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    $events = [];
    foreach (array_reverse($lines) as $line) {
        $decoded = json_decode($line, true);
        if (is_array($decoded)) $events[] = $decoded;
        if (count($events) >= $limit) break;
    }
    return $events;
}
