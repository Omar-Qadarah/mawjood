<?php

namespace App\Console\Commands;

use App\Models\Governorate;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\DemoMedicinePhotos;
use App\Support\DirectoryImagePreview;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

class WarmDirectoryImages extends Command
{
    protected $signature = 'directory:warm-images';

    protected $description = 'Prepare lightweight images for the medicine and pharmacy directories';

    public function handle(DirectoryImagePreview $previews): int
    {
        if (! function_exists('imagewebp')) {
            $this->error('PHP GD with WebP support is required to prepare directory images.');

            return self::FAILURE;
        }

        $disk = Storage::disk('local');
        $prepared = 0;
        $prepareFile = function (?string $path) use ($disk, $previews, &$prepared): void {
            if ($path && $previews->forFile($disk->path($path))) {
                $prepared++;
            }
        };

        foreach (Pharmacy::query()->searchable()->cursor() as $pharmacy) {
            $prepareFile($pharmacy->photoPath('cover'));
            $prepareFile($pharmacy->photoPath('profile'));
        }

        foreach (Medicine::query()->publicCatalog()->cursor() as $medicine) {
            if ($medicine->package_photo_removed) {
                continue;
            }
            $prepareFile($medicine->package_photo_path);
            if (! $medicine->package_photo_path && DemoMedicinePhotos::enabled()) {
                $prepareFile(DemoMedicinePhotos::path($medicine, 'package'));
                $prepareFile(DemoMedicinePhotos::path($medicine, 'combined'));
            }
        }

        foreach (Governorate::query()->cursor() as $region) {
            if ($previews->forFile(database_path('seeders/data/governorate-pharmacies/'.$region->code.'.jpg'))) {
                $prepared++;
            }
            if ($region->photo_data && (empty($region->photo_credit['demo_only']) || app()->isLocal())
                && $previews->forBytes($region->photo_data)) {
                $prepared++;
            }
        }

        $this->info("Directory previews ready: {$prepared}.");

        return self::SUCCESS;
    }
}
