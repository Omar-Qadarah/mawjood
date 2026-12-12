<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Actions\Pharmacy\SubmitReviewRequestAction;
use App\Models\ReviewRequest;
use Illuminate\Http\JsonResponse;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Pharmacy\UpdateOwnedPharmacyRequest;
use App\Http\Resources\Api\V1\Pharmacy\PharmacyResource;
use App\Models\Pharmacy;

class OwnerPharmacyDetailsController extends Controller
{
    public function show(Pharmacy $pharmacy): PharmacyResource
    {
        return PharmacyResource::make($pharmacy);
    }

    public function update(
        UpdateOwnedPharmacyRequest $request,
        Pharmacy $pharmacy,
        StagePharmacyReviewPhotos $photos,
        SubmitReviewRequestAction $action
    ): JsonResponse {
        $review = $photos->execute($request->validated(), fn (array $fields) => $action->execute($request->user(), $pharmacy, ReviewRequest::UPDATE, $fields));

        return response()->json(['data' => $review->only(['id', 'type', 'status', 'pharmacy_id', 'submitted_at'])], 201);
    }
}
