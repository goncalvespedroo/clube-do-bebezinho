<?php

declare(strict_types=1);

/** Only IDs are accepted, never code, so the panel cannot inject a script in the page. */
const PIXEL_PLATFORMS = [
    'meta' => [
        'label' => 'Meta (Facebook e Instagram)',
        'name' => 'Meta',
        'idOf' => 'ID da Meta',
        'pattern' => '/^\d{10,20}$/D',
        'hint' => 'Só números. Fica no Gerenciador de Eventos da Meta.',
    ],
    'tiktok' => [
        'label' => 'TikTok',
        'name' => 'TikTok',
        'idOf' => 'ID do TikTok',
        'pattern' => '/^[A-Z0-9]{15,30}$/D',
        'hint' => 'Letras e números. Fica no Gerenciador de Eventos do TikTok.',
    ],
    'google' => [
        'label' => 'Google Analytics',
        'name' => 'Google Analytics',
        'idOf' => 'ID do Google Analytics',
        'pattern' => '/^G-[A-Z0-9]{6,14}$/D',
        'hint' => 'Começa com G-. Fica no fluxo de dados do Google Analytics.',
    ],
];

/** The platforms that the support lets the client see and change, in the order of PIXEL_PLATFORMS. */
function clientPlatforms(): array
{
    $allowed = readJson('pixel-access.json')['client'] ?? null;

    return is_array($allowed)
        ? array_filter(PIXEL_PLATFORMS, fn (string $platform) => in_array($platform, $allowed, true), ARRAY_FILTER_USE_KEY)
        : [];
}

/** @param string[] $platforms */
function saveClientPlatforms(array $platforms): void
{
    withStorageLock(fn () => writeJson('pixel-access.json', [
        'client' => $platforms,
        'updatedAt' => date(DATE_ATOM),
    ]));
}

/** Returns the normalized ID, or null when it does not look like one of that platform. */
function validatePixelId(string $platform, mixed $value): ?string
{
    if (!is_string($value)) {
        return null;
    }

    $id = strtoupper(trim($value));

    return preg_match(PIXEL_PLATFORMS[$platform]['pattern'], $id) === 1 ? $id : null;
}

/** @return array<string, array{id: string, active: bool}> Only platforms with a valid saved ID. */
function savedPixels(): array
{
    $saved = readJson('pixels.json') ?? [];
    $pixels = [];

    foreach (array_keys(PIXEL_PLATFORMS) as $platform) {
        $entry = is_array($saved[$platform] ?? null) ? $saved[$platform] : [];
        $id = validatePixelId($platform, $entry['id'] ?? null);

        if ($id !== null) {
            $pixels[$platform] = ['id' => $id, 'active' => ($entry['active'] ?? false) === true];
        }
    }

    return $pixels;
}

/** @return array<string, string> Platform => ID. */
function activePixels(): array
{
    $active = array_filter(savedPixels(), fn (array $pixel) => $pixel['active']);

    return array_map(fn (array $pixel) => $pixel['id'], $active);
}

/**
 * Replaces the platforms that were in the form and keeps the others as they were.
 *
 * @param array<string, mixed> $submitted Platform => anything.
 * @param array<string, array{id: string, active: bool}> $pixels
 */
function savePixels(array $submitted, array $pixels): void
{
    withStorageLock(function () use ($submitted, $pixels): void {
        $others = array_diff_key(savedPixels(), $submitted);
        writeJson('pixels.json', [...$others, ...$pixels, 'updatedAt' => date(DATE_ATOM)]);
    });
}
