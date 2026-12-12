<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Actions\Pharmacy\SubmitReviewRequestAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Pharmacy\ResubmitReviewRequest;
use App\Http\Resources\Api\V1\Pharmacy\OwnerReviewRequestResource;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class OwnerReviewRequestController extends Controller
{
    public function index(Request $request, Pharmacy $pharmacy): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'type' => ['sometimes', Rule::in(ReviewRequest::TYPES)],
            'status' => ['sometimes', Rule::in(ReviewRequest::STATUSES)],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', 'between:1,100'],
        ]);

        $reviews = $pharmacy->reviewRequests()->with('revision:id,revision_of_id')
            ->when(isset($filters['type']), fn ($query) => $query->where('type', $filters['type']))
            ->when(isset($filters['status']), fn ($query) => $query->where('status', $filters['status']))
            ->latest('id')
            ->paginate($filters['per_page'] ?? 20)->withQueryString();

        return OwnerReviewRequestResource::collection($reviews);
    }

    public function show(Pharmacy $pharmacy, ReviewRequest $reviewRequest): OwnerReviewRequestResource
    {
        return OwnerReviewRequestResource::make($reviewRequest->load('revision:id,revision_of_id'));
    }

    public function resubmit(
        ResubmitReviewRequest $request,
        Pharmacy $pharmacy,
        ReviewRequest $reviewRequest,
        StagePharmacyReviewPhotos $photos,
        SubmitReviewRequestAction $action,
    ): JsonResponse {
        $review = $photos->execute($request->validated(), fn (array $fields) => $action->execute($request->user(), $pharmacy, $reviewRequest->type, $fields, $reviewRequest));

        return OwnerReviewRequestResource::make($review->load('revision:id,revision_of_id'))->response()->setStatusCode(201);
    }
}
