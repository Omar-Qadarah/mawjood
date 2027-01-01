<?php

namespace App\Support;

use App\Models\Medicine;

final class DemoMedicinePhotos
{
    public static function enabled(): bool
    {
        return app()->environment('local')
            && in_array(config('database.connections.'.config('database.default').'.database'), [
                'mawjoodsolidlocal',
                'mawjood_verified_20261130',
            ], true);
    }

    public static function path(Medicine $medicine, string $kind): ?string
    {
        $filename = $medicine->demo_photos[$kind]['file'] ?? null;

        return $medicine->catalog_status === 'listed' && is_string($filename)
            && preg_match('/\A[a-f0-9]{64}\.(?:jpg|png|webp)\z/', $filename)
            ? 'demo-medicine-photos/'.$filename
            : null;
    }

    public static function packageUrl(Medicine $medicine): ?string
    {
        if (! self::enabled()) {
            return null;
        }

        foreach (['package', 'combined'] as $kind) {
            if (empty($medicine->demo_photos[$kind]['illustration']) && self::path($medicine, $kind) !== null) {
                return route('demo.medicines.photo', [$medicine, $kind], absolute: false);
            }
        }

        return null;
    }
}
