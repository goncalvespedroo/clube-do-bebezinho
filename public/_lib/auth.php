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

/** The provider support hash, or null when the support access is off or misconfigured. */
function supportPasswordHash(): ?string
{
    $hash = SUPPORT_PASSWORD_HASH;

    return $hash !== '' && password_get_info($hash)['algo'] !== null ? $hash : null;
}

/** Ties the session to the current password: changing the hash ends every other session. */
function sessionKey(string $passwordHash): string
{
    return hash('sha256', $passwordHash);
}

function isLoggedIn(): bool
{
    $key = $_SESSION['authKey'] ?? null;

    if (!is_string($key)) {
        return false;
    }

    foreach ([storedPasswordHash(), supportPasswordHash()] as $hash) {
        if ($hash !== null && hash_equals(sessionKey($hash), $key)) {
            return true;
        }
    }

    return false;
}

/** True when the current session is tied to the support hash, not the client one. */
function isSupport(): bool
{
    $key = $_SESSION['authKey'] ?? null;
    $hash = supportPasswordHash();

    return $hash !== null && is_string($key) && hash_equals(sessionKey($hash), $key);
}

/** Checked when showing the pixels card and again when saving it. */
function canManagePixels(): bool
{
    return isSupport() || (PIXELS_PANEL && isLoggedIn());
}

/** The token field and the test code: only for the support, and only on a site that uses Meta. */
function canManageMetaToken(): bool
{
    return isSupport() && isset(availablePlatforms()['meta']);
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

/**
 * Each scope ("login", "password_change") has its own count, so mistakes in one never block the other.
 * IPv6 visitors own a whole /64, so the block applies to that prefix.
 */
function attemptKey(string $scope): string
{
    $address = $_SERVER['REMOTE_ADDR'] ?? '';
    $packed = @inet_pton($address);

    if ($packed !== false && strlen($packed) === 16) {
        $packed = substr($packed, 0, 8);
    }

    return hash('sha256', $scope . '|' . ($packed === false ? $address : $packed));
}

/**
 * Counts the attempt before the password check, so parallel requests cannot exceed the limit.
 * Returns the seconds left when the visitor is blocked, or null when the attempt may go on.
 */
function registerAttempt(string $scope): ?int
{
    return withStorageLock(function () use ($scope): ?int {
        $now = time();
        $attempts = array_filter(
            readJson('attempts.json') ?? [],
            fn ($entry) => is_array($entry) && ($entry['expiresAt'] ?? 0) > $now
        );
        $key = attemptKey($scope);
        $count = $attempts[$key]['count'] ?? 0;

        if ($count >= MAX_PASSWORD_ATTEMPTS) {
            return $attempts[$key]['expiresAt'] - $now;
        }

        $attempts[$key] = ['count' => $count + 1, 'expiresAt' => $now + BLOCK_SECONDS];
        writeJson('attempts.json', $attempts);

        return null;
    });
}

function clearAttempts(string $scope): void
{
    withStorageLock(function () use ($scope): void {
        $attempts = readJson('attempts.json') ?? [];
        unset($attempts[attemptKey($scope)]);
        writeJson('attempts.json', $attempts);
    });
}

/** Problems that can be told without checking the current password. */
function newPasswordError(string $current, string $new, string $confirmation): ?string
{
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
