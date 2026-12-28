<?php

declare(strict_types=1);

function e(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function sendPageHeaders(): void
{
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex, nofollow');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header(
        "Content-Security-Policy: default-src 'none'; style-src 'self'; font-src 'self'; "
        . "img-src 'self'; script-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    );
}

/** Changes with the file, so browsers never mix a new screen with an old stylesheet. */
function assetUrl(string $path): string
{
    return $path . '?v=' . filemtime(dirname(__DIR__) . $path);
}

/** $body is trusted HTML: escape every dynamic value with e() before passing it. */
function renderPage(string $title, string $body): void
{
    sendPageHeaders();
    ?>
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title><?= e($title . ' | ' . GROUP_NAME) ?></title>
  <link rel="icon" type="image/png" href="/images/favicon.png">
  <link rel="stylesheet" href="<?= e(assetUrl('/styles/brand.css')) ?>">
  <link rel="stylesheet" href="<?= e(assetUrl('/styles/panel.css')) ?>">
  <script src="<?= e(assetUrl('/admin/panel.js')) ?>" defer></script>
</head>
<body>
  <main>
    <img class="logo" src="/images/logo.webp" alt="<?= e(GROUP_NAME) ?>" width="560" height="560">
    <?= $body ?>
  </main>
</body>
</html>
    <?php
}

function alertBox(?string $message, string $type): string
{
    if ($message === null) {
        return '';
    }

    $role = $type === 'error' ? 'alert' : 'status';

    return '<p class="alert ' . $type . '" role="' . $role . '">' . e($message) . '</p>';
}
