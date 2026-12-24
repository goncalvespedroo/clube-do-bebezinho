<?php

declare(strict_types=1);

/**
 * Creates storage/ for a new client, with a unique first password.
 * Usage: php scripts/create-storage.php "https://chat.whatsapp.com/..."
 */

$library = dirname(__DIR__) . '/public/_lib';
require $library . '/config.php';
require $library . '/storage.php';
require $library . '/invite.php';
require $library . '/auth.php';

date_default_timezone_set('America/Sao_Paulo');
// STORAGE_DIR is relative to the public folder, so here it already points to the project root.

$url = validateInviteUrl($argv[1] ?? null);

if ($url === null) {
    fwrite(STDERR, "Informe um convite válido. Exemplo:\n  php scripts/create-storage.php \"https://chat.whatsapp.com/...\"\n");
    exit(1);
}

if (file_exists(STORAGE_DIR)) {
    fwrite(STDERR, "storage/ já existe e não foi alterada.\n");
    exit(1);
}

mkdir(STORAGE_DIR, 0700);

$password = rtrim(strtr(base64_encode(random_bytes(12)), '+/', 'Aa'), '=');
savePassword($password, mustChange: true);
saveInviteUrl($url);

echo "storage/ criada.\nSenha do primeiro acesso (aparece só agora): {$password}\n";
