<?php

declare(strict_types=1);

/** Returns the trimmed URL when it is a safe https link to a public domain, or null. */
function validateInviteUrl(mixed $value): ?string
{
    if (!is_string($value)) {
        return null;
    }

    $url = trim($value);

    // Strict charset: leaves out "@", ":" (port), "\" and line breaks, which could disguise the host.
    $pattern = '~^https://(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}/[a-z0-9._/?=&%+-]+$~iD';

    return strlen($url) <= 500 && preg_match($pattern, $url) === 1 ? $url : null;
}

/** Expects a URL already accepted by validateInviteUrl(). */
function inviteHost(string $url): string
{
    return strtolower((string) parse_url($url, PHP_URL_HOST));
}

function isTrustedInvite(string $url): bool
{
    return in_array(inviteHost($url), TRUSTED_INVITE_HOSTS, true);
}

function currentInviteUrl(): ?string
{
    return validateInviteUrl(readJson('link.json')['url'] ?? null);
}

function saveInviteUrl(string $url): void
{
    withStorageLock(fn () => writeJson('link.json', ['url' => $url, 'updatedAt' => date(DATE_ATOM)]));
}
