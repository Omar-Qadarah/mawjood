<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use RuntimeException;

final class LocalDirectoryImages
{
    private const MANIFEST = 'app/private/directory-images.json';
    private array $images = [];

    public function __construct(private string $folder, private DirectoryImagePreview $previews)
    {
        if (! DemoMedicinePhotos::enabled() || basename($folder) !== 'mawjood-directory') {
            throw new RuntimeException('Only a dedicated local demo image directory is supported.');
        }
        $rules = "Options -Indexes\nRequire local\nAddType image/webp .webp\n"
            ."<IfModule mod_headers.c>\nHeader set Cache-Control \"private, max-age=31536000, immutable\"\n"
            ."Header set Timing-Allow-Origin \"http://127.0.0.1:8000\"\nHeader set X-Content-Type-Options nosniff\n</IfModule>\n";
        if (file_exists($folder) && @file_get_contents($folder.'/.htaccess') !== $rules) {
            throw new RuntimeException('Use a new directory for the image cache.');
        }
        File::ensureDirectoryExists($folder);
        File::replace($folder.'/.htaccess', $rules);
    }

    public function add(string $url, string $source): void
    {
        foreach ([96, 192, 480, 960, 1440] as $edge) {
            $preview = $this->previews->forFile($source, $edge);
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

    public function save(): void
    {
        File::replace(storage_path(self::MANIFEST), json_encode($this->images, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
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
