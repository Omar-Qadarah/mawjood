<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Models\Governorate;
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
        $photo = Governorate::query()->whereNotNull('photo_data')->findOrFail($code, ['photo_type', 'photo_data', 'photo_credit']);
        abort_unless(in_array($photo->photo_type, ['image/avif', 'image/webp', 'image/jpeg', 'image/png'], true), 404);
        abort_if(! empty($photo->photo_credit['demo_only']) && ! app()->isLocal(), 404);
        if ($request->boolean('preview') && ($preview = $previews->forBytes($photo->photo_data))) {
            return $previews->response($request, $preview, 'public, no-cache');
        }

        $response = response($photo->photo_data, 200, [
            'Content-Type' => $photo->photo_type,
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'public, no-cache',
        ]);
        $response->setEtag(hash('sha256', $photo->photo_type.$photo->photo_data));
        $response->isNotModified($request);

        return $response;
    }
}

