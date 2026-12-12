<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReviewPharmacyPhotoController extends Controller
{
    public function owner(Pharmacy $pharmacy, ReviewRequest $reviewRequest, string $photo): StreamedResponse
    {
        return $this->admin($reviewRequest, $photo);
    }

    public function admin(ReviewRequest $reviewRequest, string $photo): StreamedResponse
    {
        $path = $reviewRequest->proposed_data[$photo.'_photo_path'] ?? null;
        $disk = Storage::disk('local');
        abort_unless($path && $disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
