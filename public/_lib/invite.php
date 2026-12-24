<?php

declare(strict_types=1);

/** Returns the trimmed URL when it is an acceptable invite, or null. */
function validateInviteUrl(mixed $value): ?string
{
    if (!is_string($value)) {
        return null;
    }

    $url = trim($value);

    // Strict charset: leaves out "@", ":" (port), "\" and line breaks, which could disguise the host.
    if (strlen($url) > 500 || !preg_match('~^https://([a-z0-9.-]+)/[A-Za-z0-9._/?=&%+-]+$~iD', $url, $match)) {
        return null;
    }

    return in_array(strtolower($match[1]), ALLOWED_INVITE_HOSTS, true) ? $url : null;
}

function currentInviteUrl(): ?string
{
    return validateInviteUrl(readJson('link.json')['url'] ?? null);
}

function saveInviteUrl(string $url): void
{
    withStorageLock(fn () => writeJson('link.json', ['url' => $url, 'updatedAt' => date(DATE_ATOM)]));
}
