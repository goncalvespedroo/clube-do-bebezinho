<?php

declare(strict_types=1);

require dirname(__DIR__, 2) . '/_lib/bootstrap.php';

/** The page does not call this for visitors who had refused the cookies. */
function handleLead(): string
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $field = fn (string $name): string => is_string($_POST[$name] ?? null) ? $_POST[$name] : '';

    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !in_array($origin, ["https://$host", "http://$host"], true)) {
        http_response_code(403);

        return 'refused';
    }

    if (preg_match('/^[A-Za-z0-9-]{16,64}$/D', $field('event_id')) !== 1) {
        http_response_code(400);

        return 'refused';
    }

    $pixelId = activePixels()['meta'] ?? null;
    $token = metaToken($pixelId);

    if ($pixelId === null || $token === null) {
        return 'off';
    }

    if (!isLeadAllowed()) {
        http_response_code(429);

        return 'limited';
    }

    $testCode = preg_match('/^TEST\d{1,10}$/D', $field('test_code')) === 1 ? $field('test_code') : '';

    return sendMetaLead($pixelId, $token, $field('event_id'), $field('fbclid'), $testCode);
}

// The browser leaves for the group right away, and the event must still go out.
ignore_user_abort(true);

try {
    $status = handleLead();
} catch (RuntimeException | JsonException $exception) {
    error_log($exception->getMessage());
    http_response_code(500);
    $status = 'unreachable';
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');

echo json_encode(['status' => $status], JSON_THROW_ON_ERROR);
