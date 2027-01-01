<?php

namespace Tests\Unit;

use App\Support\DemoMedicinePhotos;
use Tests\TestCase;

final class DemoMedicinePhotosTest extends TestCase
{
    public function test_fallback_photos_are_limited_to_known_local_demo_catalogs(): void
    {
        // Only the configuration lookup changes. No connection is opened for these names.
        $original = $this->app['env'];
        $key = 'database.connections.'.config('database.default').'.database';
        $database = config($key);
        try {
            foreach (['mawjoodsolidlocal', 'mawjood_verified_20261130'] as $catalog) {
                config([$key => $catalog]);
                $this->app['env'] = 'production';
                $this->assertFalse(DemoMedicinePhotos::enabled());
                $this->app['env'] = 'local';
                $this->assertTrue(DemoMedicinePhotos::enabled(), $catalog);
            }

            config([$key => 'unrelated']);
            $this->assertFalse(DemoMedicinePhotos::enabled());
        } finally {
            $this->app['env'] = $original;
            config([$key => $database]);
        }
    }
}
