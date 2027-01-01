<?php

declare(strict_types=1);

// A clean checkout omits Laravel's writable runtime directories.
foreach ([
    'bootstrap/cache',
    'storage/app/private',
    'storage/app/public',
    'storage/framework/cache/data',
    'storage/framework/sessions',
    'storage/framework/testing',
    'storage/framework/views',
    'storage/logs',
] as $directory) {
    $path = __DIR__.'/../'.$directory;
    if (!is_dir($path) && !mkdir($path, 0750, true) && !is_dir($path)) {
        throw new RuntimeException("Cannot create Laravel directory {$directory}");
    }
}
