<?php

declare(strict_types=1);

function startAdminSession(): void
{
    $directory = STORAGE_DIR . '/sessions';

    if (!is_dir($directory) && !@mkdir($directory, 0700) && !is_dir($directory)) {
        throw new RuntimeException('Could not create the sessions folder.');
    }

    session_save_path($directory);
    ini_set('session.gc_maxlifetime', (string) SESSION_IDLE_SECONDS);
    session_name('admin_session');
    session_start([
        'use_strict_mode' => '1',
        'use_only_cookies' => '1',
        'cookie_lifetime' => '0',
        'cookie_path' => '/admin/',
        'cookie_httponly' => '1',
        'cookie_secure' => '1',
        'cookie_samesite' => 'Strict',
        'gc_probability' => '1',
        'gc_divisor' => '100',
    ]);

    $lastSeen = $_SESSION['lastSeen'] ?? null;

    if ($lastSeen !== null && time() - $lastSeen > SESSION_IDLE_SECONDS) {
        $_SESSION = [];
        session_regenerate_id(true);
    }

    $_SESSION['lastSeen'] = time();
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function hasValidCsrfToken(): bool
{
    $token = $_POST['csrf'] ?? null;

    return is_string($token) && hash_equals($_SESSION['csrf'], $token);
}

function storedPasswordHash(): ?string
{
    $hash = readJson('auth.json')['passwordHash'] ?? null;

    return is_string($hash) && password_get_info($hash)['algo'] !== null ? $hash : null;
}

function mustChangePassword(): bool
{
    return (readJson('auth.json')['mustChange'] ?? false) === true;
}

/** Ties the session to the current password: changing the hash ends every other session. */
function sessionKey(string $passwordHash): string
{
    return hash('sha256', $passwordHash);
}

function isLoggedIn(): bool
{
    $hash = storedPasswordHash();
    $key = $_SESSION['authKey'] ?? null;

    return $hash !== null && is_string($key) && hash_equals(sessionKey($hash), $key);
}

function openSession(string $passwordHash): void
{
    session_regenerate_id(true);
    $_SESSION['authKey'] = sessionKey($passwordHash);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

function closeSession(): void
{
    $_SESSION = [];
    session_regenerate_id(true);
}

/** IPv6 visitors own a whole /64, so the block applies to that prefix. */
function visitorKey(): string
{
    $address = $_SERVER['REMOTE_ADDR'] ?? '';
    $packed = @inet_pton($address);

    if ($packed !== false && strlen($packed) === 16) {
        $packed = substr($packed, 0, 8);
    }

    return hash('sha256', $packed === false ? $address : $packed);
}

/**
 * Counts the attempt before the password check, so parallel requests cannot exceed the limit.
 * Returns false when the visitor is blocked.
 */
function registerLoginAttempt(): bool
{
    return withStorageLock(function (): bool {
        $now = time();
        $attempts = array_filter(
            readJson('attempts.json') ?? [],
            fn ($entry) => is_array($entry) && ($entry['expiresAt'] ?? 0) > $now
        );
        $key = visitorKey();
        $count = $attempts[$key]['count'] ?? 0;

        if ($count >= MAX_LOGIN_ATTEMPTS) {
            return false;
        }

        $attempts[$key] = ['count' => $count + 1, 'expiresAt' => $now + LOGIN_BLOCK_SECONDS];
        writeJson('attempts.json', $attempts);

        return true;
    });
}

function clearLoginAttempts(): void
{
    withStorageLock(function (): void {
        $attempts = readJson('attempts.json') ?? [];
        unset($attempts[visitorKey()]);
        writeJson('attempts.json', $attempts);
    });
}

/** Returns the message for the first problem found, or null when the new password is fine. */
function newPasswordError(string $current, string $new, string $confirmation): ?string
{
    if (!password_verify($current, storedPasswordHash() ?? '')) {
        return 'A senha atual não confere. Digite de novo.';
    }

    // Falls back to bytes when the text is not valid UTF-8.
    $length = preg_match_all('/./su', $new) ?: strlen($new);

    if ($length < MIN_PASSWORD_LENGTH) {
        return 'A nova senha precisa ter pelo menos ' . MIN_PASSWORD_LENGTH . ' caracteres.';
    }

    if (strlen($new) > MAX_PASSWORD_BYTES) {
        return 'A nova senha é longa demais. Use uma mais curta.';
    }

    if ($new !== $confirmation) {
        return 'A confirmação está diferente da nova senha. Digite as duas de novo.';
    }

    if ($new === $current) {
        return 'A nova senha precisa ser diferente da atual.';
    }

    return null;
}

function savePassword(string $password, bool $mustChange = false): string
{
    $hash = password_hash($password, PASSWORD_DEFAULT);

    withStorageLock(fn () => writeJson('auth.json', [
        'passwordHash' => $hash,
        'mustChange' => $mustChange,
        'updatedAt' => date(DATE_ATOM),
    ]));

    return $hash;
}
