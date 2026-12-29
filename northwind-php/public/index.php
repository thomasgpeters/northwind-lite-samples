<?php
// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
// Northwind Traders (PHP): the order desk of the VCP Lite sample. The same pages (public/), the same JSON API and the same SQL
// files (data/) as the Node.js, Python and Swift versions. Files that exist here (the pages, Bootstrap) are served by PHP's
// web server itself; every other request comes to this file.
declare(strict_types=1);

require __DIR__ . '/../src/Database.php';
require __DIR__ . '/../src/OrderDesk.php';

use Northwind\Database;
use Northwind\NotAllowed;
use Northwind\OrderDesk;

function answer(mixed $value, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($path === '/' || $path === '/index.php') {
    header('Content-Type: text/html; charset=utf-8');
    readfile(__DIR__ . '/index.html');
    exit;
}
if ($path === '/health') {
    answer(['status' => 'ok']);
}
if (!str_starts_with($path, '/api/')) {
    answer(['error' => 'Not found.'], 404);
}

try {
    $database = new class {
        private static bool $opened = false;
        public function desk(): OrderDesk
        {
            if (!self::$opened) {                       // the first request of a worker makes sure that the database exists
                Database::open();
                self::$opened = true;
            }
            return new OrderDesk(Database::connect());
        }
    };
    $desk = $database->desk();
    $body = static function (): array {
        $data = json_decode((string) file_get_contents('php://input'), true);
        return is_array($data) ? $data : [];
    };
    $text = static fn (string $key): string => trim((string) ($_GET[$key] ?? ''));
    $parts = explode('/', trim(substr($path, 5), '/'));   // after /api/

    switch (true) {
        case $method === 'GET' && $parts === ['summary']:
            answer($desk->summary());
        case $method === 'GET' && $parts === ['customers']:
            answer($desk->customers());
        case $method === 'GET' && $parts === ['products']:
            answer($desk->products());
        case $method === 'GET' && $parts === ['orders']:
            $page = max(1, (int) (is_numeric($_GET['page'] ?? null) ? $_GET['page'] : 1));
            answer($desk->orders($text('search'), $text('status'), $page));
        case $method === 'POST' && $parts === ['orders']:
            answer($desk->create($body()), 201);
        case $method === 'GET' && count($parts) === 2 && $parts[0] === 'orders' && ctype_digit($parts[1]):
            answer($desk->order((int) $parts[1]));
        case $method === 'POST' && count($parts) === 3 && $parts[0] === 'orders' && ctype_digit($parts[1]) && $parts[2] === 'ship':
            answer($desk->ship((int) $parts[1]));
        case $method === 'GET' && $parts === ['purchase-orders']:
            answer($desk->purchaseOrders());
        case $method === 'POST' && count($parts) === 3 && $parts[0] === 'purchase-orders' && ctype_digit($parts[1]) && $parts[2] === 'receive':
            answer($desk->receive((int) $parts[1]));
        default:
            answer(['error' => 'Not found.'], 404);
    }
} catch (NotAllowed $error) {
    answer(['error' => $error->getMessage()], 400);
} catch (Throwable $error) {
    error_log((string) $error);
    answer(['error' => 'Something went wrong.'], 500);
}
