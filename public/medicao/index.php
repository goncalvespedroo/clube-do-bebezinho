<?php

declare(strict_types=1);

require dirname(__DIR__) . '/_lib/bootstrap.php';

// Pixel IDs are public by nature: any page that uses one shows it in the source.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');

echo json_encode((object) activePixels(), JSON_THROW_ON_ERROR);
