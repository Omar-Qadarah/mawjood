<?php

namespace Database\Seeders;

use App\Models\Pharmacy;
use App\Support\DirectoryData;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

final class DirectoryStorefrontPhoto
{
    public static function attach(Pharmacy $pharmacy, array $photo): void
    {
        $source = DirectoryData::path('verified-pharmacy-photos/'.basename($photo['file']));
        $bytes = file_get_contents($source);
        if ($bytes === false || (getimagesizefromstring($bytes)['mime'] ?? null) !== 'image/jpeg') {
            throw new RuntimeException('The storefront photo is missing or invalid: '.$source);
        }

        $directory = 'directory-pharmacy-photos/';
        $path = $directory.hash('sha256', $bytes).'.jpg';
        $disk = Storage::disk('local');
        $credit = json_encode([
            'source' => $photo['source'],
            'focus' => $photo['focus'],
            'credit' => $photo['credit'],
            'license' => $photo['license'],
            'author_url' => $photo['author_url'] ?? null,
        ], JSON_THROW_ON_ERROR);
        if ((! $disk->exists($path) && ! $disk->put($path, $bytes))
            || (! $disk->exists($path.'.json') && ! $disk->put($path.'.json', $credit))) {
            throw new RuntimeException('Could not store the pharmacy storefront photo and credit.');
        }

        foreach (['cover_photo_path', 'profile_photo_path'] as $field) {
            if ($pharmacy->{$field} === null || str_starts_with($pharmacy->{$field}, $directory)) {
                $pharmacy->{$field} = $path;
            }
        }
    }
}
