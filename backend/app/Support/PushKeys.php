<?php

namespace App\Support;

class PushKeys
{
    public static function read(): ?array
    {
        $path = config('push.key_path');
        if (! $path || ! is_readable($path)) {
            return null;
        }

        $keys = json_decode(file_get_contents($path), true);

        return isset($keys['publicKey'], $keys['privateKey']) ? $keys : null;
    }
}
