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
function finish(?string $notice = null, string $query = ''): never
{
    if ($notice !== null) {
        $_SESSION['notice'] = $notice;
    }

    header('Location: /admin/' . $query, true, 303);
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

    $hash = storedPasswordHash();

    if ($hash === null) {
        return 'O painel ainda não está pronto. Avise quem cuida da sua página.';
    }

    if (!password_verify(postText('password'), $hash)) {
        return 'Senha incorreta. Confira e tente de novo.';
    }

    clearAttempts('login');
    openSession($hash);
    finish();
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

    if (!password_verify($current, storedPasswordHash() ?? '')) {
        return 'A senha atual não confere. Digite de novo.';
    }

    $hash = savePassword($new);
    clearAttempts('password_change');
    openSession($hash);
    finish('Senha trocada! Use a nova senha da próxima vez.');
}

$error = null;
$urlToConfirm = null;

try {
    startAdminSession();

    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $action = postText('action');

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
        } elseif ($action === 'change_link' && !mustChangePassword()) {
            $error = handleLinkChange();
            $urlToConfirm = $error === null ? validateInviteUrl(postText('url')) : null;
        }
    }

    $notice = $_SESSION['notice'] ?? null;
    unset($_SESSION['notice']);

    if (!isLoggedIn()) {
        renderLoginScreen($error);
    } elseif (mustChangePassword()) {
        renderPasswordScreen($error, isFirstAccess: true);
    } elseif (($_GET['screen'] ?? '') === 'password') {
        renderPasswordScreen($error, isFirstAccess: false);
    } elseif ($urlToConfirm !== null) {
        renderConfirmLinkScreen($urlToConfirm);
    } else {
        renderLinkScreen($error, $notice, $error === null ? '' : postText('url'));
    }
} catch (RuntimeException | JsonException $exception) {
    error_log($exception->getMessage());
    http_response_code(500);
    renderPage('Painel', alertBox(UNEXPECTED_ERROR, 'error'));
}
