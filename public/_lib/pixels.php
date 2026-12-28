<?php

declare(strict_types=1);

/** Only IDs are accepted, never code, so the panel cannot inject a script in the page. */
const PIXEL_PLATFORMS = [
    'meta' => [
        'label' => 'Meta (Facebook e Instagram)',
        'pattern' => '/^\d{10,20}$/D',
        'placeholder' => '123456789012345',
        'hint' => 'Só números. Fica no Gerenciador de Eventos da Meta.',
    ],
    'tiktok' => [
        'label' => 'TikTok',
        'pattern' => '/^[A-Z0-9]{15,30}$/D',
        'placeholder' => 'C4ABCDEFGHIJ12345678',
        'hint' => 'Letras e números. Fica no Gerenciador de Eventos do TikTok.',
    ],
    'google' => [
        'label' => 'Google Analytics',
        'pattern' => '/^G-[A-Z0-9]{6,14}$/D',
        'placeholder' => 'G-ABC1234567',
        'hint' => 'Começa com G-. Fica no fluxo de dados do Google Analytics.',
    ],
];

/** The platforms of PIXEL_OPTIONS, in the order of PIXEL_PLATFORMS. */
function availablePlatforms(): array
{
    return array_intersect_key(PIXEL_PLATFORMS, array_flip(PIXEL_OPTIONS));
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

/** @return array<string, array{id: string, active: bool}> Every platform with a valid saved ID, available or not. */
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
    $available = array_intersect_key(savedPixels(), availablePlatforms());
    $active = array_filter($available, fn (array $pixel) => $pixel['active']);

    return array_map(fn (array $pixel) => $pixel['id'], $active);
}

/**
 * Replaces the available platforms and keeps the others as they were.
 *
 * @param array<string, array{id: string, active: bool}> $pixels
 */
function savePixels(array $pixels): void
{
    withStorageLock(function () use ($pixels): void {
        $hidden = array_diff_key(savedPixels(), availablePlatforms());
        writeJson('pixels.json', [...$hidden, ...$pixels, 'updatedAt' => date(DATE_ATOM)]);
    });
}
