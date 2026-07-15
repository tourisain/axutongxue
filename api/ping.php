<?php
// 健康检查接口 - 同时用于测试 PHP 是否可用
require __DIR__ . '/config.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

// 检查数据目录
$dataDirOk = is_dir(DATA_DIR);
$dirWritable = $dataDirOk && is_writable(DATA_DIR);

echo json_encode([
    'status' => 'ok',
    'php' => PHP_VERSION,
    'server' => $_SERVER['SERVER_SOFTWARE'] ?? 'unknown',
    'time' => date('c'),
    'data_dir' => $dataDirOk ? 'exists' : 'missing',
    'data_writable' => $dirWritable,
    'collect_enabled' => true
], JSON_UNESCAPED_UNICODE);
