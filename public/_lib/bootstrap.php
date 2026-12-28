<?php

declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');
// Otherwise a fatal error may log part of the arguments, such as a password or the token.
ini_set('zend.exception_ignore_args', '1');
date_default_timezone_set('America/Sao_Paulo');

require __DIR__ . '/config.php';
require __DIR__ . '/storage.php';
require __DIR__ . '/invite.php';
require __DIR__ . '/pixels.php';
require __DIR__ . '/auth.php';
require __DIR__ . '/meta.php';
require __DIR__ . '/view.php';
