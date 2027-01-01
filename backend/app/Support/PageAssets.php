<?php

namespace App\Support;

use Illuminate\Support\Facades\Vite;

final class PageAssets
{
    private const ROUTES = [
        'HomePage' => ['/'],
        'AboutPage' => ['/about'],
        'PharmacyPartnerPage' => ['/for-pharmacies'],
        'PharmacyDirectory' => ['/pharmacy-directory'],
        'FavoritesPage' => ['/favorites'],
        'CustomerSearchPage' => ['/search', '/medicine-directory'],
        'OwnerPage' => ['/owner'],
        'AdminPage' => ['/admin'],
        'ReservationPage' => ['/reserve', '/read-prescription', '/my-profile'],
        'BookingHistoryPage' => ['/my-reservations'],
        'PharmacyProfile' => ['/pharmacies/:pharmacy'],
        'AuthLayout' => ['/login', '/signup', '/forgot-password', '/admin/login', '/admin/forgot-password'],
    ];

    /** Share the initial route's manifest lookup with the browser's navigation hints. */
    public static function navigation(string $path): array
    {
        $file = public_path('build/manifest.json');
        if (Vite::isRunningHot() || ! is_file($file)) {
            return [[], [], []];
        }

        $manifest = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);
        $entry = 'src/main.jsx';
        $groups = $pageKeys = [];
        foreach (array_unique($manifest[$entry]['dynamicImports'] ?? []) as $key) {
            $name = $manifest[$key]['name'];
            if (! isset(self::ROUTES[$name])) {
                continue;
            }
            $pageKeys[$name] = $key;
            $groups[$name] = self::assets($manifest, $key, $entry);
        }

        $route = str_starts_with($path, '/pharmacies/') ? '/pharmacies/:pharmacy' : $path;
        $initial = $groups['AuthLayout'] ?? [];
        foreach (self::ROUTES as $name => $paths) {
            if (in_array($route, $paths, true)) {
                $initial = $groups[$name] ?? [];
                break;
            }
        }

        // Warm only the requested dashboard, including static imports of its shell.
        // Charts, maps and other lazily loaded sections stay on demand.
        $dashboardAssets = [];
        $dashboard = match (true) {
            $route === '/owner' && request()->query('view') === 'dashboard' => 'src/features/dashboard/OwnerDashboard.jsx',
            $route === '/admin' && request()->query('section', 'dashboard') === 'dashboard' => 'src/features/admin-dashboard/AdminDashboard.jsx',
            default => null,
        };
        if ($dashboard !== null && isset($manifest[$dashboard], $pageKeys[$name])) {
            $dashboardAssets = self::assets($manifest, $dashboard, $entry);
            foreach ($manifest[$pageKeys[$name]]['imports'] ?? [] as $dependency) {
                if ($dependency !== $entry) {
                    $dashboardAssets += self::assets($manifest, $dependency, $entry);
                }
            }
        }

        // Start the selected owner dashboard alongside the shell, without preloading charts or maps.
        if ($route === '/owner') {
            $initial += $dashboardAssets;
        }

        // The directory is a nested lazy view. Start its assets with the parent route.
        $directory = 'src/customer/MedicineDirectory.jsx';
        if ($route === '/medicine-directory' && isset($manifest[$directory])
            && ! request()->filled('catalog_item')
            && ! request()->filled('medicine_id') && ! request()->filled('search')) {
            $initial += self::assets($manifest, $directory, $entry);
        }

        $profile = 'src/customer/CustomerProfile.jsx';
        if ($route === '/my-profile' && isset($manifest[$profile])) {
            $initial += self::assets($manifest, $profile, $entry);
        }

        $files = $routes = [];
        foreach ($groups as $name => $assets) {
            // A small group already finishes alongside the page request.
            if (count(array_diff_key($assets, $initial)) <= 3) {
                continue;
            }
            $indexes = [];
            foreach (array_diff_key($assets, $initial) as $asset => $_) {
                $files[$asset] ??= count($files);
                $indexes[] = $files[$asset];
            }
            foreach (self::ROUTES[$name] as $target) {
                $routes[$target] = $indexes;
            }
        }

        return [$initial, ['base' => asset('build').'/', 'files' => array_keys($files), 'routes' => $routes], array_diff_key($dashboardAssets, $initial)];
    }

    private static function assets(array $manifest, string $key, string $entry): array
    {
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
}
