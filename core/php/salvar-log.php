<?php
/**
 * QG do Papai — Endpoint Leve de Logs (.txt) (versao_v2.1)
 *
 * Grava arquivos .txt do log de validação dentro de ../../assets/logs/
 * quando hospedado em servidor PHP (qgdopapai.com.br).
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = [
    'https://qgdopapai.com.br',
    'https://www.qgdopapai.com.br',
    'https://chat.qgdopapai.com.br',
    'https://jogos.qgdopapai.com.br',
];

if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
}
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function respondJson(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    respondJson(405, ['ok' => false, 'error' => 'Método não permitido. Use POST.']);
}

$rawBody = file_get_contents('php://input');
$parsed = json_decode((string) $rawBody, true);
$content = is_array($parsed)
    ? (string) ($parsed['content'] ?? '')
    : (string) ($_POST['content'] ?? '');
$version = is_array($parsed)
    ? (string) ($parsed['version'] ?? 'versao_v2.1')
    : (string) ($_POST['version'] ?? 'versao_v2.1');

$content = trim($content);
if ($content === '') {
    respondJson(400, ['ok' => false, 'error' => 'Conteúdo do log vazio.']);
}
if (strlen($content) > 256 * 1024) {
    respondJson(413, ['ok' => false, 'error' => 'Log excede o tamanho máximo permitido.']);
}

$rootDir = dirname(__DIR__, 2);
$logsDir = $rootDir . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'logs';
if (!is_dir($logsDir) && !mkdir($logsDir, 0755, true) && !is_dir($logsDir)) {
    respondJson(500, ['ok' => false, 'error' => 'Não foi possível preparar a pasta assets/logs.']);
}

$realLogsDir = realpath($logsDir);
if ($realLogsDir === false) {
    respondJson(500, ['ok' => false, 'error' => 'Pasta assets/logs indisponível.']);
}

$safeVersion = preg_replace('/[^a-zA-Z0-9_.-]/', '_', $version) ?? 'versao_v2.1';
$fileName = 'log_' . $safeVersion . '_' . date('Ymd_His') . '.txt';
$targetPath = $realLogsDir . DIRECTORY_SEPARATOR . $fileName;

if (file_put_contents($targetPath, $content . PHP_EOL, LOCK_EX) === false) {
    respondJson(500, ['ok' => false, 'error' => 'Não foi possível gravar o arquivo de log.']);
}

respondJson(200, [
    'ok' => true,
    'file' => $fileName,
    'url' => './assets/logs/' . $fileName,
]);
