<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Models\Governorate;
use App\Support\BundledDirectoryImage;
use App\Support\GovernoratePhoto;
use Illuminate\Support\Facades\Storage;
use App\Support\DirectoryImagePreview;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class GovernoratePhotoController
{
    public function __invoke(Request $request, string $code, DirectoryImagePreview $previews): Response
    {
        if ($request->boolean('illustration')) {
            $governorate = Governorate::query()->findOrFail($code, ['code']);
            $path = database_path('seeders/data/governorate-pharmacies/'.$governorate->code.'.jpg');
            abort_unless(is_file($path), 404);
            if ($request->boolean('preview') && ($preview = $previews->forFile($path))) {
                return $previews->response($request, $preview, 'public, no-cache');
            }
            return response()->file($path, ['Content-Type' => 'image/jpeg', 'Cache-Control' => 'public, no-cache']);
        }
        $photo = Governorate::query()->whereNotNull('photo_path')->findOrFail($code, ['photo_type', 'photo_path', 'photo_credit']);
        abort_unless(in_array($photo->photo_type, ['image/avif', 'image/webp', 'image/jpeg', 'image/png'], true), 404);
        abort_if(! empty($photo->photo_credit['demo_only']) && ! app()->isLocal(), 404);
        abort_unless(GovernoratePhoto::valid($photo->photo_path), 404);
        $path = Storage::disk('local')->path($photo->photo_path);
        if (! is_file($path)) {
            return BundledDirectoryImage::response($photo->photo_path);
        }
        if ($request->boolean('preview') && ($preview = $previews->forFile($path))) {
            return $previews->response($request, $preview, 'public, no-cache');
        }

        $response = response()->file($path, [
            'Content-Type' => $photo->photo_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'public, no-cache',
        ]);
        $response->setEtag(hash('sha256', $photo->photo_type.pathinfo($path, PATHINFO_FILENAME)));
        $response->isNotModified($request);

        return $response;
    }
}

