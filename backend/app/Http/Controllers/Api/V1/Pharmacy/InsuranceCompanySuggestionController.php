<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\SubmitReviewRequestAction;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InsuranceCompanySuggestionController extends Controller
{
    public function __invoke(Request $request, SubmitReviewRequestAction $action): JsonResponse
    {
        $data = $request->validate([
            'pharmacy_id' => ['required', 'integer', 'exists:pharmacies,id'],
            'name' => ['required', 'string', 'max:120', 'regex:/\S/u'],
        ]);
        $review = $action->execute($request->user(), Pharmacy::findOrFail($data['pharmacy_id']), ReviewRequest::INSURANCE, $data);

        return response()->json(['data' => $review->only(['id', 'type', 'status', 'pharmacy_id', 'submitted_at'])], 201);
    }
}
