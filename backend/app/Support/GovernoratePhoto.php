<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use RuntimeException;

final class GovernoratePhoto
{
    public static function store(string $bytes): string
    {
        $extension = match (@getimagesizefromstring($bytes)['mime'] ?? null) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/avif' => 'avif',
            default => throw new RuntimeException('Invalid governorate photo.'),
        };
        $path = 'governorate-photos/'.hash('sha256', $bytes).'.'.$extension;
        $disk = Storage::disk('local');
        if (! $disk->exists($path) && ! $disk->put($path, $bytes)) {
            throw new RuntimeException('Cannot write governorate photo.');
        }
        if (self::read($path) !== $bytes) {
            throw new RuntimeException('Governorate photo verification failed.');
        }

        return $path;
    }

    public static function valid(?string $path): bool
    {
        return $path && preg_match('~\Agovernorate-photos/[a-f0-9]{64}\.(jpg|png|webp|avif)\z~', $path);
    }

    public static function read(string $path): string
    {
        $bytes = self::valid($path) ? Storage::disk('local')->get($path) : null;
        if (! $bytes || hash('sha256', $bytes) !== pathinfo($path, PATHINFO_FILENAME)) {
            throw new RuntimeException('Missing or corrupt governorate photo.');
        }

        return $bytes;
    }
}
