<?php

declare(strict_types=1);

/**
 * Creates public/_lib/support.php with the hash of the provider support password.
 * The file is kept out of Git and ships with every build. Run it once in the working copy.
 * Usage: php scripts/create-support.php "your-support-password"
 */

require dirname(__DIR__) . '/public/_lib/config.php';

$password = $argv[1] ?? '';
$length = preg_match_all('/./su', $password) ?: strlen($password);

if ($length < MIN_PASSWORD_LENGTH) {
    fwrite(STDERR, "Use uma senha com pelo menos " . MIN_PASSWORD_LENGTH . " caracteres.\n"
        . "  php scripts/create-support.php \"sua-senha-de-suporte\"\n");
    exit(1);
}

if (strlen($password) > MAX_PASSWORD_BYTES) {
    fwrite(STDERR, "Essa senha é longa demais. Use uma mais curta.\n");
    exit(1);
}

$hash = password_hash($password, PASSWORD_DEFAULT);
$file = dirname(__DIR__) . '/public/_lib/support.php';

file_put_contents(
    $file,
    "<?php\n\n// Acesso de suporte do provedor. Gerado por scripts/create-support.php.\n"
        . "// NÃO versionar. Entra no site em todo build.\nreturn '" . $hash . "';\n"
);

echo "Acesso de suporte criado em public/_lib/support.php.\nRode o build e publique para ativar.\n";
