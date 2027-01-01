<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Models\Medicine;
use App\Support\DirectoryImagePreview;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class PublicMedicinePackagePhotoController
{
    public function __invoke(Request $request, int $medicine, DirectoryImagePreview $previews): Response
    {
        $item = Medicine::query()->publicCatalog()->findOrFail($medicine);
        $path = $item->package_photo_path;
        if (! $path) {
            $photo = $item->publicPackagePhotoUrl();
            abort_unless($photo, 404);

            return redirect($photo.($request->boolean('preview') ? '?preview=1' : ''));
        }
        $disk = Storage::disk('local');
        abort_unless(! $item->package_photo_removed && $disk->exists($path), 404);
        if ($request->boolean('preview') && ($preview = $previews->forFile($disk->path($path), medicine: true))) {
            return $previews->response($request, $preview, 'public, no-cache');
        }

        return $disk->response($path, null, [
            'Cache-Control' => 'public, no-cache',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
