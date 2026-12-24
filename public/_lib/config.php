<?php

declare(strict_types=1);

const GROUP_NAME = 'Clube do Bebezinho';

/** Exact hosts accepted as a group invite. Add the client's smart invite domain here. */
const ALLOWED_INVITE_HOSTS = ['chat.whatsapp.com'];

const MIN_PASSWORD_LENGTH = 10;
/** bcrypt ignores everything after byte 72. */
const MAX_PASSWORD_BYTES = 72;

/** Wrong passwords in a row before the visitor has to wait. */
const MAX_PASSWORD_ATTEMPTS = 5;
const BLOCK_SECONDS = 15 * 60;
const SESSION_IDLE_SECONDS = 30 * 60;

/** Sits next to the public folder, never inside it. */
define('STORAGE_DIR', dirname(__DIR__, 2) . '/storage');
