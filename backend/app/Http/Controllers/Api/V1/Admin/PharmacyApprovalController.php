<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\ActivatePharmacyAction;
use App\Actions\Pharmacy\DecideReviewRequestAction;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class PharmacyApprovalController extends Controller
{
    public function __invoke(
        Request $request,
        Pharmacy $pharmacy,
        ActivatePharmacyAction $activate,
        DecideReviewRequestAction $decide,
    ): Response {
        $review = ReviewRequest::query()->where('pharmacy_id', $pharmacy->id)
            ->where('type', ReviewRequest::REGISTRATION)->latest('id')->first();

        if ($review) {
            $decide->execute($review, $request->user(), true);
        } else {
            DB::transaction(fn () => $activate->execute(
                Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id),
                $request->user(),
            ));
        }

        return response()->noContent();
    }
}
