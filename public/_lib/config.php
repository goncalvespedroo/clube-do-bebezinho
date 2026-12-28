<?php

declare(strict_types=1);

const GROUP_NAME = 'Clube do Bebezinho';

/** Exact hosts saved right away. Any other domain needs a confirmation in the panel. */
const TRUSTED_INVITE_HOSTS = ['chat.whatsapp.com'];

const MIN_PASSWORD_LENGTH = 10;
/** bcrypt ignores everything after byte 72. */
const MAX_PASSWORD_BYTES = 72;

/** Wrong passwords in a row before the visitor has to wait. */
const MAX_PASSWORD_ATTEMPTS = 5;
const BLOCK_SECONDS = 15 * 60;
const SESSION_IDLE_SECONDS = 30 * 60;

/**
 * Paid extra. true lets the client change the pixels in the panel. The support access always
 * can, and the pixels already saved keep working either way.
 */
const PIXELS_PANEL = false;

/** Platforms available on this site. The others stay hidden and off, but keep what was saved. */
const PIXEL_OPTIONS = ['meta']; // opções: 'meta', 'tiktok', 'google'

/** Meta keeps each version for about two years: https://developers.facebook.com/docs/graph-api/changelog */
const META_GRAPH_URL = 'https://graph.facebook.com/v27.0';

/** Leads sent by the server for the same address. */
const MAX_LEADS_PER_WINDOW = 60;
const LEAD_WINDOW_SECONDS = 10 * 60;

/** Sits next to the public folder, never inside it. */
define('STORAGE_DIR', dirname(__DIR__, 2) . '/storage');

/**
 * Provider support access. The hash lives in support.php, which is kept out of Git
 * (the repository is public) and out of the web (_lib is blocked). It ships with every
 * build, is the same for every client, and the panel never writes to it, so the client
 * cannot remove it. Empty means the support access is off. Create it with
 * scripts/create-support.php.
 */
$supportHashFile = __DIR__ . '/support.php';
define('SUPPORT_PASSWORD_HASH', is_file($supportHashFile) ? (string) (require $supportHashFile) : '');
