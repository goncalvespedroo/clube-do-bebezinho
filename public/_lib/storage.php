<?php

declare(strict_types=1);

/** Returns null when the file is missing or corrupted. */
function readJson(string $name): ?array
{
    $path = STORAGE_DIR . '/' . $name;
    $content = is_file($path) ? @file_get_contents($path) : false;
    $data = $content === false ? null : json_decode($content, true);

    return is_array($data) ? $data : null;
}

/** Atomic: readers see the old file or the new one, never a partial write. */
function writeJson(string $name, array $data): void
{
    $json = json_encode(
        $data,
        JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
    );
    $temporary = STORAGE_DIR . '/' . $name . '.' . bin2hex(random_bytes(6)) . '.tmp';

    if (@file_put_contents($temporary, $json . "\n") === false) {
        @unlink($temporary);
        throw new RuntimeException('Could not write to the storage folder.');
    }

    chmod($temporary, 0600);

    if (!rename($temporary, STORAGE_DIR . '/' . $name)) {
        unlink($temporary);
        throw new RuntimeException('Could not replace the storage file.');
    }
}

/** Serializes every read-then-write sequence over the storage folder. */
function withStorageLock(callable $callback): mixed
{
    $handle = @fopen(STORAGE_DIR . '/.lock', 'c');

    if ($handle === false || !flock($handle, LOCK_EX)) {
        throw new RuntimeException('Could not lock the storage folder.');
    }

    try {
        return $callback();
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}
