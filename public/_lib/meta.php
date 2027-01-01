<?php

declare(strict_types=1);

/** The token is a secret: it is never shown, logged or sent to the page. */
function validateMetaToken(string $value): ?string
{
    $token = trim($value);

    return preg_match('/^[A-Za-z0-9_-]{50,500}$/D', $token) === 1 ? $token : null;
}

/** Each token belongs to one pixel, so a token saved for another ID is ignored. */
function metaToken(?string $pixelId): ?string
{
    $saved = readJson('meta-token.json') ?? [];
    $token = is_string($saved['token'] ?? null) ? validateMetaToken($saved['token']) : null;

    return $pixelId !== null && ($saved['pixelId'] ?? null) === $pixelId ? $token : null;
}

function saveMetaToken(string $pixelId, string $token): void
{
    withStorageLock(fn () => writeJson('meta-token.json', [
        'pixelId' => $pixelId,
        'token' => $token,
        'updatedAt' => date(DATE_ATOM),
    ]));
}

function deleteMetaToken(): void
{
    withStorageLock(function (): void {
        $path = STORAGE_DIR . '/meta-token.json';

        if (is_file($path) && !unlink($path)) {
            throw new RuntimeException('Could not delete the token.');
        }
    });
}

/** Keeps a flood of fake leads from tying up the server. Mobile visitors share addresses, so it is loose. */
function isLeadAllowed(): bool
{
    return withStorageLock(function (): bool {
        $now = time();
        $visitors = array_filter(
            readJson('leads.json') ?? [],
            fn ($entry) => is_array($entry) && ($entry['expiresAt'] ?? 0) > $now
        );
        $key = attemptKey('lead');
        $entry = $visitors[$key] ?? ['count' => 0, 'expiresAt' => $now + LEAD_WINDOW_SECONDS];

        if ($entry['count'] >= MAX_LEADS_PER_WINDOW) {
            return false;
        }

        $entry['count']++;
        $visitors[$key] = $entry;
        writeJson('leads.json', $visitors);

        return true;
    });
}

/** Browser data that Meta uses to match the click to the ad. None of it may be hashed. */
function metaUserData(string $clickId): array
{
    $data = [
        'client_ip_address' => $_SERVER['REMOTE_ADDR'] ?? '',
        'client_user_agent' => substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 500),
    ];

    foreach (['fbp' => '_fbp', 'fbc' => '_fbc'] as $field => $cookie) {
        $value = $_COOKIE[$cookie] ?? null;

        if (is_string($value) && preg_match('/^fb\.\d\.\d+\.[\w.-]{1,500}$/D', $value) === 1) {
            $data[$field] = $value;
        }
    }

    // Without the pixel script there is no cookie, but the ad click is still in the address.
    if (!isset($data['fbc']) && preg_match('/^[\w.-]{1,500}$/D', $clickId) === 1) {
        $data['fbc'] = 'fb.1.' . (time() * 1000) . '.' . $clickId;
    }

    return array_filter($data, fn (string $value) => $value !== '');
}

/** Returns "sent", "invalid_token", "rejected" or "unreachable". */
function sendMetaLead(string $pixelId, string $token, string $eventId, string $clickId, string $testCode): string
{
    $body = [
        'access_token' => $token,
        'data' => [[
            'event_name' => 'Lead',
            'event_time' => time(),
            // Same ID as the browser event: Meta counts the pair only once.
            'event_id' => $eventId,
            'action_source' => 'website',
            'event_source_url' => $_SERVER['HTTP_ORIGIN'] . '/',
            'user_data' => metaUserData($clickId),
        ]],
    ];

    if ($testCode !== '') {
        $body['test_event_code'] = $testCode;
    }

    $request = curl_init(META_GRAPH_URL . '/' . $pixelId . '/events');
    curl_setopt_array($request, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => json_encode($body, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 5,
    ]);

    // Meta counts the repeated event ID once, so trying again never duplicates the lead.
    for ($try = 1; $try <= META_LEAD_TRIES; $try++) {
        $response = curl_exec($request);
        $answer = is_string($response) ? json_decode($response, true) : null;
        $isTemporary = !is_array($answer)
            || curl_getinfo($request, CURLINFO_RESPONSE_CODE) >= 500
            || ($answer['error']['is_transient'] ?? false) === true;

        if (!$isTemporary) {
            break;
        }

        if ($try < META_LEAD_TRIES) {
            sleep(1);
        }
    }

    if (!is_string($response)) {
        error_log('Meta lead: connection error ' . curl_errno($request));

        return 'unreachable';
    }

    if (($answer['events_received'] ?? 0) === 1) {
        return 'sent';
    }

    // Only the codes: the message from Meta may repeat the token.
    $code = (int) ($answer['error']['code'] ?? 0);
    error_log('Meta lead: refused, code ' . $code . ', subcode ' . (int) ($answer['error']['error_subcode'] ?? 0));

    return $code === 190 ? 'invalid_token' : 'rejected';
}
