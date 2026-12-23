<?php

namespace App\Console\Commands;

use App\Models\Governorate;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\BundledDirectoryImage;
use App\Support\DemoMedicinePhotos;
use App\Support\DirectoryImagePreview;
use App\Support\GovernoratePhoto;
use App\Support\LocalDirectoryImages;
use Illuminate\Console\Command;

class WarmDirectoryImages extends Command
{
    protected $signature = 'directory:warm-images {--apache-root= : Local demo Apache document root} {--pharmacy=} {--medicine=}';

    protected $description = 'Prepare lightweight images for the medicine and pharmacy directories';

    public function handle(DirectoryImagePreview $previews): int
    {
        if (! function_exists('imagewebp')) {
            $this->error('PHP GD with WebP support is required to prepare directory images.');

            return self::FAILURE;
        }

        $pharmacy = $this->option('pharmacy');
        $medicine = $this->option('medicine');
        if (($pharmacy !== null && $medicine !== null)
            || (($pharmacy ?? $medicine) !== null && ! preg_match('/^[1-9][0-9]*$/D', $pharmacy ?? $medicine))) {
            return self::INVALID;
        }

        $root = $this->option('apache-root');
        if ($pharmacy || $medicine) {
            $root = LocalDirectoryImages::configuredRoot();
        }
        if (($pharmacy || $medicine) && (! $root || ! is_dir($root.'/mawjood-directory'))) {
            return self::FAILURE;
        }
        $static = $root && is_dir($root)
            ? new LocalDirectoryImages(realpath($root).'/mawjood-directory', $previews) : null;
        if ($static) {
            $static->rebuild($pharmacy, $medicine, fn () => $this->prepare($previews, $static, $pharmacy, $medicine));
        } else {
            $this->prepare($previews, null, null, null);
        }

        return self::SUCCESS;
    }

    private function prepare(DirectoryImagePreview $previews, ?LocalDirectoryImages $static, ?int $pharmacyId, ?int $medicineId): void
    {
        $prepared = 0;
        $prepareFile = function (?string $path, bool $medicine = false) use ($previews, &$prepared): void {
            if ($path && $previews->forFile(BundledDirectoryImage::source($path), medicine: $medicine)) {
                $prepared++;
            }
        };

        $pharmacies = Pharmacy::query()->searchable()->when($pharmacyId, fn ($q) => $q->whereKey($pharmacyId));
        foreach ($medicineId ? [] : $pharmacies->cursor() as $pharmacy) {
            foreach (['cover', 'profile'] as $kind) {
                $path = $pharmacy->photoPath($kind);
                $prepareFile($path);
                if ($static && (preg_match('~\Adirectory-pharmacy-photos/(?:(?:demo/)?(?:generated-)?[a-f0-9]{64}\.(?:jpg|png|webp)|storefronts/[a-f0-9]{64}\.webp)\z~', $path ?? '')
                    || preg_match('~^pharmacy-(?:review-)?photos/[a-zA-Z0-9]{40}\.(?:jpg|jpeg|png|webp)$~D', $path ?? ''))) {
                    $static->add($pharmacy->photoUrl($kind), BundledDirectoryImage::source($path));
                }
            }
        }

        $medicines = Medicine::query()->publicCatalog()->when($medicineId, fn ($q) => $q->whereKey($medicineId));
        foreach ($pharmacyId ? [] : $medicines->cursor() as $medicine) {
            if ($medicine->package_photo_removed) {
                continue;
            }
            $prepareFile($medicine->package_photo_path, true);
            if ($static && preg_match('~^medicine-package-photos/[a-zA-Z0-9]{40}\.(?:jpg|jpeg|png|webp)$~D', $medicine->package_photo_path ?? '')) {
                $static->add($medicine->publicPackagePhotoUrl(), BundledDirectoryImage::source($medicine->package_photo_path), medicine: true);
            }
            if (! $medicine->package_photo_path && DemoMedicinePhotos::enabled()) {
                foreach (['package', 'combined'] as $kind) {
                    $path = DemoMedicinePhotos::path($medicine, $kind);
                    $prepareFile($path, true);
                    $url = route('demo.medicines.photo', [$medicine, $kind], absolute: false);
                    if ($path && $medicine->publicPackagePhotoUrl() === $url) {
                        $static?->add($url, BundledDirectoryImage::source($path), medicine: true);
                    }
                }
            }
        }

        if ($pharmacyId || $medicineId) {
            return;
        }

        foreach (Governorate::query()->cursor() as $region) {
            if (! preg_match('/\A[a-zA-Z0-9]+\z/', $region->code)) {
                continue;
            }
            $url = '/api/v1/customer/governorates/'.$region->code.'/photo';
            $illustration = database_path('seeders/data/governorate-pharmacies/'.$region->code.'.jpg');
            if ($previews->forFile($illustration)) {
                $prepared++;
            }
            $static?->add($url.'?illustration=1', $illustration);
            if (GovernoratePhoto::valid($region->photo_path) && (empty($region->photo_credit['demo_only']) || app()->isLocal())) {
                $prepareFile($region->photo_path);
                $static?->add($url, BundledDirectoryImage::source($region->photo_path));
            }
        }

        $this->info("Directory previews ready: {$prepared}.");
    }
}
