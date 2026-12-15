<?php

namespace App\Http\Controllers\Customer;

use App\Models\Medicine;
use App\Support\DemoMedicinePhotos;
use App\Support\BundledDirectoryImage;
use App\Support\DirectoryImagePreview;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class DemoMedicinePhotoController
{
    public function show(Request $request, Medicine $medicine, string $photo, DirectoryImagePreview $previews): Response
    {
        $this->requireLocalDemo();

        $path = DemoMedicinePhotos::path($medicine, $photo);
        $disk = Storage::disk('local');
        abort_unless($path, 404);
        if (! $disk->exists($path)) {
            return BundledDirectoryImage::response($path);
        }
        if ($request->boolean('preview') && ($preview = $previews->forFile($disk->path($path)))) {
            return $previews->response($request, $preview);
        }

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
