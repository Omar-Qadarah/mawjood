<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Actions\Pharmacy\SubmitReviewRequestAction;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnerPharmacyPhotoController extends Controller
{
    public function __invoke(
        Request $request,
        Pharmacy $pharmacy,
        string $photo,
        StagePharmacyReviewPhotos $photos,
        SubmitReviewRequestAction $submit,
    ): JsonResponse {
        $key = $photo.'_photo';
        $fields = $request->isMethod('POST')
            ? [$key => $request->validate(['image' => array_slice(StagePharmacyReviewPhotos::rules()[$key], 1)])['image']]
            : ['remove_'.$key => true];
        $review = $photos->execute($fields, fn (array $data) => $submit->execute($request->user(), $pharmacy, ReviewRequest::UPDATE, $data));

        return response()->json(['data' => $review->only(['id', 'type', 'status', 'pharmacy_id', 'submitted_at'])], 201);
    }
}
