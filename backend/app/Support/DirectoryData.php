<?php

namespace App\Support;

final class DirectoryData
{
    public static function path(string $file): string
    {
        $root = database_path('seeders/data/');
        $local = $root.'private/'.$file;

        return app()->isLocal() && is_file($local) ? $local : $root.$file;
    }

    public static function read(string $file): array
    {
        return json_decode(file_get_contents(self::path($file)), true, flags: JSON_THROW_ON_ERROR);
    }
}
