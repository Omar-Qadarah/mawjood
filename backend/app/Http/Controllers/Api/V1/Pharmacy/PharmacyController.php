<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\RegisterPharmacyAction;
use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Pharmacy\StorePharmacyRequest;
use App\Http\Resources\Api\V1\Pharmacy\PharmacyResource;
use App\Models\ReviewRequest;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;

class PharmacyController extends Controller
{
    public function store(
        StorePharmacyRequest $request,
        RegisterPharmacyAction $action,
        StagePharmacyReviewPhotos $photos,
    ): JsonResponse {
        try {
            $pharmacy = $photos->execute($request->validated(), fn (array $fields) => $action->execute($request->user(), $fields));
        } catch (UniqueConstraintViolationException) {
            abort(409, 'A pharmacy with this license is already registered.');
        }

        $review = ReviewRequest::query()->where('pharmacy_id', $pharmacy->id)
            ->where('type', ReviewRequest::REGISTRATION)->firstOrFail();

        return PharmacyResource::make($pharmacy)
            ->additional(['review_request' => $review->only(['id', 'type', 'status', 'submitted_at'])])
            ->response()
            ->setStatusCode(201);
    }
}
