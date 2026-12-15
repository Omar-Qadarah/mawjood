<?php

namespace Database\Seeders;

use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class DemoDirectoryImageSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Demo images are for local installations only.');
        }

        $this->call(HomeContentSeeder::class);
        $pharmacy = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')
            ->where('name_en', 'Mawjood Demo Stock Pharmacy')->first();
        if ($pharmacy && ! $pharmacy->cover_photo_path && ! $pharmacy->profile_photo_path) {
            foreach (['cover', 'profile'] as $kind) {
                $path = "directory-pharmacy-photos/demo/amman-{$kind}.jpg";
                $this->copyImage(database_path('seeders/data/governorate-pharmacies/Amman.jpg'), $path);
                $pharmacy->forceFill([$kind.'_photo_path' => $path]);
            }
            $pharmacy->save();
        }

        // Fictional packs must not display another brand or strength.
        $packages = require __DIR__.'/data/demo_medicines.php';
        $medicines = Medicine::where('manufacturer_name', 'Mawjood Demo')
            ->whereIn('name_en', array_column(array_column($packages, 'medicine'), 'name_en'))
            ->whereNull('package_photo_path')->where('package_photo_removed', false)
            ->whereNull('demo_photos')->get();
        foreach ($medicines as $medicine) {
            $path = "demo-packages/{$medicine->id}.svg";
            $this->copyImage(public_path('images/customer/medicine-package.svg'), $path);
            $medicine->forceFill(['package_photo_path' => $path])->save();
        }
    }

    private function copyImage(string $source, string $path): void
    {
        $disk = Storage::disk('local');
        if (! $disk->exists($path) && ! $disk->put($path, file_get_contents($source))) {
            throw new RuntimeException('Could not install the demo image.');
        }
    }
}
