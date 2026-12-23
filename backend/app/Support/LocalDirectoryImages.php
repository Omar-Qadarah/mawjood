<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use RuntimeException;

final class LocalDirectoryImages
{
    private const MANIFEST = 'app/private/directory-images.json';
    private const ROOT = 'app/private/directory-apache-root';
    private array $images = [];
    private array $retired = [];

    public static function configuredRoot(): ?string
    {
        $path = storage_path(self::ROOT);
        if (! is_file($path)) {
            return null;
        }

        $root = @file_get_contents($path);
        return $root && self::allowed($root.'/mawjood-directory') ? $root : null;
    }

    private static function allowed(string $folder): bool
    {
        return DemoMedicinePhotos::enabled() || (app()->environment('testing')
            && realpath(dirname($folder)) !== false
            && realpath(dirname($folder)) === realpath(storage_path('framework/testing')));
    }

    // Serialize the read, render and publish cycle against other uploads and full rebuilds.
    public function rebuild(?int $pharmacy, ?int $medicine, callable $build): void
    {
        $lock = fopen(storage_path(self::MANIFEST.'.lock'), 'c');
        if (! $lock || ! flock($lock, LOCK_EX)) {
            throw new RuntimeException('Could not lock directory images.');
        }

        try {
            $manifest = storage_path(self::MANIFEST);
            $old = is_file($manifest) ? json_decode(file_get_contents($manifest), true, flags: JSON_THROW_ON_ERROR) : [];
            foreach ($old as $url => $variants) {
                if (($pharmacy && ! str_starts_with($url, '/pharmacies/'.$pharmacy.'/photos/'))
                    || ($medicine && ! str_starts_with($url, '/api/v1/medicines/catalog/'.$medicine.'/package-photo')
                        && ! str_starts_with($url, '/demo/medicines/'.$medicine.'/photos/'))) {
                    $this->images[$url] = $variants;
                } elseif ($pharmacy || $medicine) {
                    foreach ($variants as $id) {
                        $this->retired[$id] = true;
                    }
                }
            }
            $build();
            $this->save();
        } finally {
            fclose($lock);
        }
    }

    public function __construct(private string $folder, private DirectoryImagePreview $previews)
    {
        if (! self::allowed($folder) || basename($folder) !== 'mawjood-directory') {
            throw new RuntimeException('Only a dedicated local demo image directory is supported.');
        }
        $rules = "Options -Indexes\nRequire local\nAddType image/webp .webp\n"
            ."<IfModule mod_headers.c>\nHeader set Cache-Control \"private, max-age=31536000, immutable\"\n"
            ."Header set Timing-Allow-Origin \"http://127.0.0.1:8000\"\nHeader set X-Content-Type-Options nosniff\n</IfModule>\n";
        if (file_exists($folder) && @file_get_contents($folder.'/.htaccess') !== $rules) {
            throw new RuntimeException('Use a new directory for the image cache.');
        }
        if (is_dir($folder)) {
            return;
        }
        File::ensureDirectoryExists($folder);
        File::replace($folder.'/.htaccess', $rules);
    }

    public function add(string $url, string $source, bool $medicine = false): void
    {
        foreach ([96, 192, 480, 960, 1440] as $edge) {
            $preview = $this->previews->forFile($source, $edge, $medicine);
            if (! $preview) {
                continue;
            }
            $id = substr(hash_file('sha256', $preview), 0, 32);
            $target = $this->folder.'/'.$id.'.webp';
            if (! is_file($target)) {
                File::replace($target, file_get_contents($preview));
            }
            $this->images[$url][$edge] = $id;
        }
    }

    private function save(): void
    {
        File::replace(storage_path(self::MANIFEST), json_encode($this->images, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
        if (self::configuredRoot() !== dirname($this->folder)) {
            File::replace(storage_path(self::ROOT), dirname($this->folder));
        }
        foreach ($this->images as $variants) {
            foreach ($variants as $id) {
                unset($this->retired[$id]);
            }
        }
        foreach (array_keys($this->retired) as $id) {
            if (preg_match('/^[a-f0-9]{32}$/D', $id)) {
                File::delete($this->folder.'/'.$id.'.webp');
            }
        }
    }

    public static function settings(Request $request): ?array
    {
        if (! DemoMedicinePhotos::enabled() || $request->getHost() !== '127.0.0.1'
            || $request->ip() !== '127.0.0.1' || $request->isSecure()) {
            return null;
        }
        $file = storage_path(self::MANIFEST);

        return is_file($file) ? json_decode(file_get_contents($file), true) : null;
    }
}
