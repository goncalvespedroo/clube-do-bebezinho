<?php

declare(strict_types=1);

require dirname(__DIR__) . '/_lib/bootstrap.php';
require __DIR__ . '/screens.php';

const UNEXPECTED_ERROR = 'Não foi possível concluir agora. Tente de novo. Se continuar, avise quem cuida da sua página.';

function postText(string $name): string
{
    $value = $_POST[$name] ?? '';

    return is_string($value) ? $value : '';
}

/** Redirecting after a successful POST keeps a page refresh from sending the form again. */
function finish(?string $notice = null, string $card = 'group'): never
{
    if ($notice !== null) {
        $_SESSION['notice'] = ['text' => $notice, 'card' => $card];
    }

    // The fragment brings the browser back to the card that was saved.
    header('Location: /admin/' . ($card === 'group' ? '' : '#' . $card), true, 303);
    exit;
}

function blockedMessage(int $secondsLeft): string
{
    $minutes = (int) ceil($secondsLeft / 60);

    return 'Muitas senhas erradas seguidas. Espere ' . $minutes
        . ($minutes === 1 ? ' minuto' : ' minutos') . ' e tente de novo.';
}

/** Returns the error message to display. A successful login redirects. */
function handleLogin(): string
{
    $secondsLeft = registerAttempt('login');

    if ($secondsLeft !== null) {
        return blockedMessage($secondsLeft);
    }

    $password = postText('password');
    $clientHash = storedPasswordHash();

    if ($clientHash !== null && password_verify($password, $clientHash)) {
        clearAttempts('login');
        openSession($clientHash);
        finish();
    }

    $supportHash = supportPasswordHash();

    if ($supportHash !== null && password_verify($password, $supportHash)) {
        clearAttempts('login');
        openSession($supportHash);
        finish();
    }

    if ($clientHash === null && $supportHash === null) {
        return 'O painel ainda não está pronto. Avise quem cuida da sua página.';
    }

    return 'Senha incorreta. Confira e tente de novo.';
}

/** Returns the error message to display, or null when the link waits for a confirmation. */
function handleLinkChange(): ?string
{
    $url = validateInviteUrl(postText('url'));

    if ($url === null) {
        return 'Esse link não é um convite válido, então o anterior continua valendo. '
            . 'No WhatsApp, abra o grupo, toque em "Convidar via link", copie e cole aqui.';
    }

    if (!isTrustedInvite($url) && postText('confirmed') !== '1') {
        return null;
    }

    saveInviteUrl($url);
    finish('Link salvo! O botão da página já leva para o novo grupo.');
}

function handlePasswordChange(): string
{
    $current = postText('current_password');
    $new = postText('new_password');
    $error = newPasswordError($current, $new, postText('confirmation'));

    if ($error !== null) {
        return $error;
    }

    // Limited too, so a session left open cannot be used to guess the password.
    $secondsLeft = registerAttempt('password_change');

    if ($secondsLeft !== null) {
        return blockedMessage($secondsLeft);
    }

    // Support resets the client's password, confirming with its own password.
    if (isSupport()) {
        if (!password_verify($current, (string) supportPasswordHash())) {
            return 'A senha de suporte não confere. Digite de novo.';
        }

        savePassword($new, mustChange: true);
        clearAttempts('password_change');
        openSession((string) supportPasswordHash());
        finish('Senha da cliente redefinida! Passe a nova senha para ela; no próximo acesso o sistema pede para ela criar a dela.');
    }

    if (!password_verify($current, storedPasswordHash() ?? '')) {
        return 'A senha atual não confere. Digite de novo.';
    }

    $hash = savePassword($new);
    clearAttempts('password_change');
    openSession($hash);
    finish('Senha trocada! Use a nova senha da próxima vez.');
}

/** All or nothing: returns the error message when any ID is wrong. A successful save redirects. */
function handlePixelsChange(): string
{
    // A platform allowed while the panel was open is not in the form, and must not be erased.
    $submitted = array_filter(
        manageablePlatforms(),
        fn (string $platform) => isset($_POST[$platform . '_id']),
        ARRAY_FILTER_USE_KEY
    );
    $pixels = [];

    foreach ($submitted as $platform => $settings) {
        $typed = trim(postText($platform . '_id'));
        $isOn = postText($platform . '_active') === '1';

        if ($typed === '' && $isOn) {
            return 'Cole o ' . $settings['idOf'] . ' para ligar o pixel, ou deixe pausado.';
        }

        if ($typed === '') {
            continue;
        }

        $id = validatePixelId($platform, $typed);

        if ($id === null) {
            return pixelIdError($platform, $settings['label'], $typed);
        }

        $pixels[$platform] = ['id' => $id, 'active' => $isOn];
    }

    $metaId = $pixels['meta']['id'] ?? null;
    $newToken = null;

    // The field exists only for the support, so a value sent by the client is ignored.
    if (isSupport() && trim(postText('meta_token')) !== '') {
        $newToken = validateMetaToken(postText('meta_token'));

        if ($newToken === null) {
            return 'O token da Meta não parece certo, então nada foi alterado. Copie o token inteiro, sem espaços.';
        }

        if ($metaId === null) {
            return 'Para salvar o token, preencha também o ID da Meta. Nada foi alterado.';
        }
    }

    $removesToken = isSupport() && postText('remove_meta_token') === '1';

    $before = savedPixels();
    savePixels($submitted, $pixels);

    if ($newToken !== null) {
        saveMetaToken((string) $metaId, $newToken);
    } elseif ($removesToken || (isset($submitted['meta']) && metaToken($metaId) === null)) {
        // Also covers a new pixel ID: the old token does not work for it.
        deleteMetaToken();
    }

    finish(savedPixelsMessage($before, $pixels) . (isSupport() ? saveClientAccess($submitted) : ''), 'pixels');
}

/** Only for the support. Returns the sentence to add to the message, empty when nothing changed. */
function saveClientAccess(array $submitted): string
{
    $before = clientPlatforms();
    $after = array_filter(
        PIXEL_PLATFORMS,
        fn (string $platform) => isset($submitted[$platform])
            ? postText($platform . '_client') === '1'
            : isset($before[$platform]),
        ARRAY_FILTER_USE_KEY
    );

    if ($after === $before) {
        return '';
    }

    saveClientPlatforms(array_keys($after));
    $names = array_column($after, 'name');
    $last = array_pop($names);

    return match (true) {
        $last === null => ' A cliente agora não vê nenhum pixel.',
        $names === [] => ' A cliente agora vê: ' . $last . '.',
        default => ' A cliente agora vê: ' . implode(', ', $names) . ' e ' . $last . '.',
    };
}

/** Says what is valid now, one platform at a time. */
function savedPixelsMessage(array $before, array $after): string
{
    $sentences = [];

    foreach (PIXEL_PLATFORMS as $platform => $settings) {
        if (isset($after[$platform])) {
            $sentences[] = $settings['name']
                . ($after[$platform]['active'] ? ' está rodando na página.' : ' está pausado e não mede nada.');
        } elseif (isset($before[$platform]) && !isset(savedPixels()[$platform])) {
            $sentences[] = $settings['name'] . ' foi removido e não mede nada.';
        }
    }

    return 'Salvo! ' . ($sentences === [] ? 'Nenhum pixel tem ID ainda.' : implode(' ', $sentences));
}

function pixelIdError(string $platform, string $label, string $typed): string
{
    $reason = match (true) {
        str_contains($typed, '<') => 'Cole só o ID, não o código inteiro.',
        $platform === 'google' && stripos($typed, 'AW-') === 0
            => 'O código AW- é do Google Ads. Aqui vai o do Google Analytics, que começa com G-.',
        default => 'Confira se copiou o ID inteiro.',
    };

    return 'O ID de ' . $label . ' não parece certo, então nada foi alterado. ' . $reason;
}

$error = null;
$errorCard = 'group';
$urlToConfirm = null;

try {
    startAdminSession();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $action = postText('action');
        $errorCard = $action === 'change_pixels' && canManagePixels() ? 'pixels' : 'group';

        if (!hasValidCsrfToken()) {
            $error = 'A página ficou aberta por muito tempo. Tente de novo.';
        } elseif ($action === 'login') {
            $error = handleLogin();
        } elseif (!isLoggedIn()) {
            $error = 'Sua sessão terminou. Digite a senha para continuar.';
        } elseif ($action === 'logout') {
            closeSession();
            finish();
        } elseif ($action === 'change_password') {
            $error = handlePasswordChange();
        } elseif ($action === 'change_link' && (!mustChangePassword() || isSupport())) {
            $error = handleLinkChange();
            $urlToConfirm = $error === null ? validateInviteUrl(postText('url')) : null;
        } elseif ($action === 'change_pixels' && canManagePixels() && (!mustChangePassword() || isSupport())) {
            $error = handlePixelsChange();
        }
    }

    $notice = $_SESSION['notice'] ?? null;
    unset($_SESSION['notice']);

    if (!isLoggedIn()) {
        renderLoginScreen($error);
    } elseif (mustChangePassword() && !isSupport()) {
        renderPasswordScreen($error, isFirstAccess: true);
    } elseif (($_GET['screen'] ?? '') === 'password') {
        renderPasswordScreen($error, isFirstAccess: false);
    } elseif ($urlToConfirm !== null) {
        renderConfirmLinkScreen($urlToConfirm);
    } else {
        $alerts = [
            $errorCard => alertBox($error, 'error'),
        ];

        if (is_array($notice)) {
            $alerts[$notice['card']] = ($alerts[$notice['card']] ?? '') . alertBox($notice['text'], 'success');
        }

        renderHomeScreen($alerts, $error === null ? '' : postText('url'), $errorCard === 'pixels');
    }
} catch (RuntimeException | JsonException $exception) {
    error_log($exception->getMessage());
    http_response_code(500);
    renderPage('Painel', alertBox(UNEXPECTED_ERROR, 'error'));
}
