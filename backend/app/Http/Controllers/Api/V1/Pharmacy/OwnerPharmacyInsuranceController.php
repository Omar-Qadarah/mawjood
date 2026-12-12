<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Actions\Pharmacy\SubmitReviewRequestAction;
use App\Http\Requests\Api\V1\Pharmacy\PharmacyDetailsRequest;
use App\Models\ReviewRequest;

class OwnerPharmacyInsuranceController extends Controller
{
    public function show(Pharmacy $pharmacy): JsonResponse
    {
        return response()->json(['data' => $pharmacy->acceptedInsurers()->pluck('insurance_companies.id')]);
    }

    public function update(Request $request, Pharmacy $pharmacy, SubmitReviewRequestAction $action): JsonResponse
    {
        $fields = $request->validate(PharmacyDetailsRequest::insurerRules(required: true));
        $review = $action->execute($request->user(), $pharmacy, ReviewRequest::UPDATE, $fields);

        return response()->json(['data' => $review->only(['id', 'type', 'status', 'pharmacy_id', 'submitted_at'])], 201);
    }
}
