<?php
// Optional Baota companion for the static archive. No database or Node service.
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function reply(int $status, array $payload): void {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}
function fail(int $status, string $message): void { reply($status, ['ok' => false, 'message' => $message]); }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail(405, '此接口仅用于维护操作。');
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 4096) fail(413, '请求过大。');
if (isset($_SERVER['HTTP_ORIGIN'])) {
    $origin = parse_url($_SERVER['HTTP_ORIGIN']);
    $expected = strtolower($_SERVER['HTTP_HOST'] ?? '');
    $actual = strtolower(($origin['host'] ?? '') . (isset($origin['port']) ? ':' . $origin['port'] : ''));
    if ($actual !== $expected) fail(403, '请从本站评分表进行维护。');
}

// Keep the configuration OUTSIDE the website root. Never ship a real key in HTML.
$passwordHash = getenv('RATING_SYNC_PASSWORD_HASH') ?: '';
$configPath = dirname(__DIR__) . '/rating-sync-config.php';
if (!$passwordHash && is_file($configPath)) {
    $config = require $configPath;
    $passwordHash = is_array($config) ? (string)($config['password_hash'] ?? '') : '';
}
if (!$passwordHash || !password_get_info($passwordHash)['algo']) fail(503, '尚未配置维护口令，请完成宝塔同步接口配置。');

// Bound attempts per source IP, including failed authentication. No credential is logged.
$statePath = sys_get_temp_dir() . '/waltz-rating-' . hash('sha256', __DIR__ . ($_SERVER['REMOTE_ADDR'] ?? '')) . '.json';
$stateFile = fopen($statePath, 'c+');
if (!$stateFile || !flock($stateFile, LOCK_EX)) fail(503, '维护服务忙，请稍后重试。');
$state = json_decode(stream_get_contents($stateFile) ?: '{}', true) ?: [];
$now = time();
if (($state['window'] ?? 0) < $now - 60) $state = ['window' => $now, 'attempts' => 0, 'last_prepare' => 0];
if (($state['attempts'] ?? 0) >= 20) { flock($stateFile, LOCK_UN); fclose($stateFile); fail(429, '请求过于频繁，请一分钟后重试。'); }
$state['attempts'] = ($state['attempts'] ?? 0) + 1;
rewind($stateFile); ftruncate($stateFile, 0); fwrite($stateFile, json_encode($state)); fflush($stateFile);
flock($stateFile, LOCK_UN); fclose($stateFile);

$requestBody = file_get_contents('php://input', false, null, 0, 4097);
if ($requestBody === false || strlen($requestBody) > 4096) fail(413, '请求过大。');
try { $input = json_decode($requestBody, true, 16, JSON_THROW_ON_ERROR); }
catch (Throwable $error) { fail(400, '请求格式无效。'); }
if (!is_array($input)) fail(400, '请求格式无效。');
$key = $input['key'] ?? '';
if (!is_string($key) || strlen($key) > 1024 || !password_verify($key, $passwordHash)) fail(401, '维护口令不正确。');
$action = $input['action'] ?? '';
if (!in_array($action, ['prepare', 'commit'], true)) fail(400, '维护操作无效。');
if (!extension_loaded('curl') || !class_exists('DOMDocument')) fail(503, 'PHP 需要启用 cURL 和 DOM 扩展。');

function wiki(array $query): array {
    $url = 'https://wiki.biligame.com/metalwaltz/api.php?' . http_build_query(array_merge($query, ['format' => 'json', 'formatversion' => '2']));
    $curl = curl_init($url);
    curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 20,
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_USERAGENT => 'SteelMaidenArchive/1.0 (manual rating synchronization)']);
    $body = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if (!is_string($body) || $status !== 200 || strlen($body) > 2000000) throw new RuntimeException('原站暂时不可用，请稍后重试。');
    $result = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    if (isset($result['error'])) throw new RuntimeException('原站未能返回评分数据。');
    return $result;
}
function checkMarkup(string $html): void {
    $previousErrors = libxml_use_internal_errors(true);
    $document = new DOMDocument();
    $loaded = $document->loadHTML('<?xml encoding="utf-8" ?>' . $html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
    libxml_clear_errors(); libxml_use_internal_errors($previousErrors);
    if (!$loaded) throw new RuntimeException('原站评分结构无效。');
    $modes = [];
    foreach ($document->getElementsByTagName('table') as $table) {
        $rows = $table->getElementsByTagName('tr');
        $heading = $rows->item(0) ? preg_replace('/\s+/u', '', $rows->item(0)->textContent) : '';
        $mode = strpos($heading, 'PVE部分') !== false ? 'PVE' : (strpos($heading, 'PVP部分') !== false ? 'PVP' : null);
        if (!$mode) continue;
        if (in_array($mode, $modes, true)) throw new RuntimeException('原站存在重复评分表。');
        foreach (['SS', 'S', 'A', 'B', 'C', 'D', 'E'] as $rank) {
            if (!preg_match('/[【〖]' . $rank . '[】〗]\s*Rank/u', $table->textContent)) throw new RuntimeException('原站评分分档不完整。');
        }
        if ($table->getElementsByTagName('img')->length < 10) throw new RuntimeException('原站评分角色不完整。');
        $modes[] = $mode;
    }
    if (count($modes) !== 2) throw new RuntimeException('未能识别 PVE 和 PVP 评分表。');
}
function readWire(?int $revision): array {
    $query = ['action' => 'parse', 'prop' => 'text|revid'];
    if ($revision === null) $query['page'] = '钢舞姬评分表'; else $query['oldid'] = (string)$revision;
    $parsed = wiki($query)['parse'] ?? [];
    if (($parsed['title'] ?? '') !== '钢舞姬评分表' || !is_int($parsed['revid'] ?? null) || !is_string($parsed['text'] ?? null)) throw new RuntimeException('未能核对评分表来源。');
    checkMarkup($parsed['text']);
    $details = wiki(['action' => 'query', 'prop' => 'revisions', 'revids' => (string)$parsed['revid'], 'rvprop' => 'timestamp|user']);
    $metadata = $details['query']['pages'][0]['revisions'][0] ?? [];
    if (!isset($metadata['timestamp'], $metadata['user'])) throw new RuntimeException('未能核对原站版本信息。');
    $zone = new DateTimeZone('Asia/Shanghai');
    return ['schemaVersion' => 1, 'revision' => $parsed['revid'], 'html' => $parsed['text'],
        'editor' => $metadata['user'], 'sourceUpdatedAt' => (new DateTimeImmutable($metadata['timestamp']))->setTimezone($zone)->format('Y-m-d'),
        'capturedAt' => (new DateTimeImmutable('now', $zone))->format('Y-m-d')];
}

try {
    if ($action === 'prepare') {
        // Stage a candidate. The client verifies every role-to-maiden mapping before commit.
        $stateFile = fopen($statePath, 'c+');
        if (!$stateFile || !flock($stateFile, LOCK_EX)) fail(503, '维护服务忙，请稍后重试。');
        $state = json_decode(stream_get_contents($stateFile) ?: '{}', true) ?: [];
        if (($state['last_prepare'] ?? 0) > time() - 10) { flock($stateFile, LOCK_UN); fclose($stateFile); fail(429, '刚刚已发起同步，请十秒后重试。'); }
        $state['last_prepare'] = time();
        rewind($stateFile); ftruncate($stateFile, 0); fwrite($stateFile, json_encode($state)); fflush($stateFile);
        flock($stateFile, LOCK_UN); fclose($stateFile);
        reply(200, ['ok' => true, 'wire' => readWire(null)]);
    }
    $revision = $input['revision'] ?? null;
    if (!is_int($revision) || $revision <= 0) fail(400, '评分版本无效。');
    // Re-fetch the official immutable revision; the client cannot upload arbitrary content.
    $wire = readWire($revision);
    $lock = fopen(sys_get_temp_dir() . '/waltz-rating-save-' . hash('sha256', __DIR__) . '.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) fail(409, '另一位维护者正在保存，请稍后重试。');
    $target = __DIR__ . '/data/rating-table-live.json';
    $current = is_file($target) ? json_decode(file_get_contents($target), true) : null;
    if (is_array($current) && ($current['revision'] ?? 0) > $revision) { flock($lock, LOCK_UN); fclose($lock); fail(409, '服务器已有更新版本，请重新同步。'); }
    $wire['syncedAt'] = gmdate('c');
    $temporary = tempnam(dirname($target), '.rating-table-');
    if (!$temporary) throw new RuntimeException('无法写入评分数据目录，请检查 PHP 用户权限。');
    try {
        $content = json_encode($wire, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (file_put_contents($temporary, $content, LOCK_EX) === false) throw new RuntimeException('评分保存失败。');
        chmod($temporary, 0644);
        if (!rename($temporary, $target)) throw new RuntimeException('评分替换失败，原评分保持不变。');
    } finally { if (is_file($temporary)) unlink($temporary); flock($lock, LOCK_UN); fclose($lock); }
    reply(200, ['ok' => true, 'wire' => $wire]);
} catch (Throwable $error) {
    fail(502, $error instanceof RuntimeException ? $error->getMessage() : '同步失败，服务器原评分保持不变。');
}
