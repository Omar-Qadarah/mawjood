<?php

namespace App\Support;

use Illuminate\Support\Facades\Vite;

final class PageAssets
{
    /** Start fetching only the initial route's static dependencies alongside the router. */
    public static function preloads(string $path): array
    {
        $file = public_path('build/manifest.json');
        if (Vite::isRunningHot() || ! is_file($file)) {
            return [];
        }

        $name = match ($path) {
            '/' => 'HomePage',
            '/about' => 'AboutPage',
            '/for-pharmacies' => 'PharmacyPartnerPage',
            '/pharmacy-directory' => 'PharmacyDirectory',
            '/search' => 'CustomerSearchPage',
            '/owner' => 'OwnerPage',
            '/admin' => 'AdminPage',
            '/reserve', '/medicine-directory', '/read-prescription', '/my-profile', '/my-reservations' => 'ReservationPage',
            default => str_starts_with($path, '/pharmacies/') ? 'PharmacyProfile' : 'AuthLayout',
        };
        $manifest = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
        $entry = 'src/main.jsx';
        foreach ($manifest[$entry]['dynamicImports'] ?? [] as $key) {
            if (($manifest[$key]['name'] ?? null) !== $name) {
                continue;
            }

            $assets = [];
            foreach ([$key, ...($manifest[$key]['imports'] ?? [])] as $dependency) {
                if ($dependency === $entry) {
                    continue;
                }
                $chunk = $manifest[$dependency];
                $assets[$chunk['file']] = 'modulepreload';
                foreach ($chunk['css'] ?? [] as $style) {
                    $assets[$style] = 'preload';
                }
            }

            return $assets;
        }

        return [];
    }
}
