<?php

namespace App\Support;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

final class DirectoryImagePreview
{
    private const MAX_EDGE = 640;
    private const QUALITY = 88;
    private const CARD_EDGE = 480;
    private const CARD_QUALITY = 82;

    public function forCard(string $source): ?string
    {
        return $this->forFile($source, self::CARD_EDGE, quality: self::CARD_QUALITY);
    }

    public function forFile(string $source, int $edge = self::MAX_EDGE, bool $medicine = false, int $quality = self::QUALITY): ?string
    {
        $size = is_file($source) ? filesize($source) : false;
        if ($size === false || $size <= 0 || $size > 12000000) {
            return null;
        }

        $key = hash_file('sha256', $source).'|'.$edge.'|'.$quality.($medicine ? '|package-v1' : '');

        return $this->cached($key, static function () use ($source): string|false {
            if (function_exists('exif_read_data') && preg_match('/\.jpe?g$/i', $source)) {
                $orientation = @exif_read_data($source, 'IFD0')['Orientation'] ?? 1;
                if ($orientation !== 1) {
                    return false;
                }
            }

            return @file_get_contents($source);
        }, $edge, $medicine, $quality);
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

    private function cached(string $key, callable $source, int $edge, bool $medicine, int $quality): ?string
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

        $padding = 0;
        if ($medicine && imageistruecolor($original)) {
            // Remove only solid white outer margins, retaining pale edges and shadows.
            $trimmed = imagecropauto($original, IMG_CROP_WHITE);
            if ($trimmed && min(imagesx($trimmed), imagesy($trimmed)) >= 16
                && (imagesx($trimmed) < $size[0] * 0.9 || imagesy($trimmed) < $size[1] * 0.9)) {
                $original = $trimmed;
                $size = [imagesx($original), imagesy($original)];
                $padding = (int) round(min($edge, max($size)) * 0.045);
            }
            unset($trimmed);
        }

        $scale = min(1, ($edge - 2 * $padding) / max($size[0], $size[1]));
        $width = max(1, (int) round($size[0] * $scale));
        $height = max(1, (int) round($size[1] * $scale));
        $preview = imagecreatetruecolor($width + 2 * $padding, $height + 2 * $padding);
        if (! $preview) {
            return null;
        }

        imagealphablending($preview, false);
        imagesavealpha($preview, true);
        if ($padding) {
            imagefill($preview, 0, 0, 0xffffff);
        }
        imagecopyresampled($preview, $original, $padding, $padding, 0, 0, $width, $height, $size[0], $size[1]);

        if (! is_dir($folder) && ! @mkdir($folder, 0775, true) && ! is_dir($folder)) {
            return null;
        }
        $temporary = @tempnam($folder, 'preview-');
        if ($temporary === false) {
            return null;
        }

        try {
            if (@imagewebp($preview, $temporary, $quality)) {
                $length = filesize($temporary);
                if ($length > 0 && ($length < strlen($bytes) || $padding > 0) && @rename($temporary, $path)) {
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
