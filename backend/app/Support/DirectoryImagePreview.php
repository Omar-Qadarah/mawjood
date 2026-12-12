<?php

namespace App\Support;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

final class DirectoryImagePreview
{
    private const MAX_EDGE = 640;
    private const QUALITY = 78;

    public function forFile(string $source): ?string
    {
        $size = is_file($source) ? filesize($source) : false;
        if ($size === false || $size <= 24000 || $size > 12000000) {
            return null;
        }

        $key = $source.'|'.filemtime($source).'|'.$size;

        return $this->cached($key, static function () use ($source): string|false {
            if (function_exists('exif_read_data') && preg_match('/\.jpe?g$/i', $source)) {
                $orientation = @exif_read_data($source, 'IFD0')['Orientation'] ?? 1;
                if ($orientation !== 1) {
                    return false;
                }
            }

            return @file_get_contents($source);
        });
    }

    public function forBytes(string $bytes): ?string
    {
        if (strlen($bytes) <= 24000 || strlen($bytes) > 12000000) {
            return null;
        }

        return $this->cached(hash('sha256', $bytes), static fn () => $bytes);
    }

    public function response(Request $request, string $path, string $cacheControl = 'private, no-cache'): BinaryFileResponse
    {
        $response = new BinaryFileResponse($path, headers: [
            'Content-Type' => 'image/webp',
            'Cache-Control' => $cacheControl,
            'X-Content-Type-Options' => 'nosniff',
        ], public: false);
        if (! str_contains($cacheControl, 'no-store')) {
            $response->setEtag(pathinfo($path, PATHINFO_FILENAME));
            $response->isNotModified($request);
        }

        return $response;
    }

    private function cached(string $key, callable $source): ?string
    {
        $folder = storage_path('app/private/directory-previews');
        $path = $folder.'/'.hash('sha256', 'v1|'.$key).'.webp';
        if (is_file($path)) {
            return $path;
        }
        if (! function_exists('imagewebp')) {
            return null;
        }

        $bytes = $source();
        $size = $bytes ? @getimagesizefromstring($bytes) : false;
        if (! $size || $size[0] * $size[1] > 16000000 || max($size[0], $size[1]) < 1) {
            return null;
        }

        $original = @imagecreatefromstring($bytes);
        if (! $original) {
            return null;
        }

        $scale = min(1, self::MAX_EDGE / max($size[0], $size[1]));
        $width = max(1, (int) round($size[0] * $scale));
        $height = max(1, (int) round($size[1] * $scale));
        $preview = imagecreatetruecolor($width, $height);
        if (! $preview) {
            return null;
        }

        imagealphablending($preview, false);
        imagesavealpha($preview, true);
        imagecopyresampled($preview, $original, 0, 0, 0, 0, $width, $height, $size[0], $size[1]);

        if (! is_dir($folder) && ! @mkdir($folder, 0775, true) && ! is_dir($folder)) {
            return null;
        }
        $temporary = @tempnam($folder, 'preview-');
        if ($temporary === false) {
            return null;
        }

        try {
            if (@imagewebp($preview, $temporary, self::QUALITY)) {
                $length = filesize($temporary);
                if ($length > 0 && $length < strlen($bytes) && @rename($temporary, $path)) {
                    clearstatcache(true, $path);

                    return $path;
                }
            }

            return is_file($path) ? $path : null;
        } finally {
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }
    }
}
