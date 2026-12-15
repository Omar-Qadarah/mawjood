<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

final class BundledDirectoryImage
{
    private const DIRECTORY = 'seeders/data/local-directory/';

    private static function entry(string $path): ?array
    {
        if (! app()->isLocal() || ! preg_match('~\A(?:directory-pharmacy-photos/(?:demo/)?(?:generated-)?|demo-medicine-photos/|governorate-photos/)[a-f0-9]{64}\.(?:jpg|png|webp)\z~', $path)) {
            return null;
        }

        static $manifest;
        $manifest ??= json_decode(file_get_contents(database_path(self::DIRECTORY.'manifest.json')), true, flags: JSON_THROW_ON_ERROR);

        return $manifest[hash('sha256', $path)] ?? null;
    }

    public static function credit(string $path): ?array
    {
        return self::entry($path)['credit'] ?? null;
    }

    public static function source(string $path): string
    {
        $original = Storage::disk('local')->path($path);
        if (is_file($original)) {
            return $original;
        }

        $id = self::entry($path)['image'] ?? '';
        return preg_match('/\A[a-f0-9]{32}\z/', $id)
            ? database_path(self::DIRECTORY.$id.'.webp') : $original;
    }

    public static function response(string $path): BinaryFileResponse
    {
        $source = self::source($path);
        abort_unless(is_file($source) && str_ends_with($source, '.webp'), 404);

        return new BinaryFileResponse($source, headers: [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'private, no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ], public: false);
    }
}
