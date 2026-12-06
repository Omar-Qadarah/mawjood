<?php

namespace App\Http\Controllers\Customer;

use App\Models\Medicine;
use App\Support\DemoMedicinePhotos;
use Illuminate\Support\Facades\Storage;
use Illuminate\View\View;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DemoMedicinePhotoController
{
    public function index(): View
    {
        $this->requireLocalDemo();

        $medicines = Medicine::query()->where('catalog_status', 'listed')->orderBy('name_en')->get();

        return view('customer.demo-medicine-photos', [
            'medicines' => $medicines,
            'productSources' => $medicines->mapWithKeys(fn (Medicine $medicine) => [
                $medicine->id => collect($medicine->demo_photos)->pluck('product_sources')->flatten()->filter()->unique(),
            ]),
            'photoLabels' => [
                'package' => 'Package',
                'contents' => 'Contents',
                'combined' => 'Package and contents',
            ],
        ]);
    }

    public function show(Medicine $medicine, string $photo): StreamedResponse
    {
        $this->requireLocalDemo();

        $path = DemoMedicinePhotos::path($medicine, $photo);
        $disk = Storage::disk('local');
        abort_unless($path !== null && $disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function requireLocalDemo(): void
    {
        abort_unless(DemoMedicinePhotos::enabled(), 404);
    }
}
