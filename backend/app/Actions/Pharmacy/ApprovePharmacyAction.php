<?php

namespace App\Actions\Pharmacy;

use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class ApprovePharmacyAction
{
    public function __construct(
        private readonly ActivatePharmacyAction $activate,
        private readonly DecideReviewRequestAction $decide,
    ) {}

    public function execute(Pharmacy $pharmacy, User $actor): void
    {
        $review = ReviewRequest::query()->where('pharmacy_id', $pharmacy->id)
            ->where('type', ReviewRequest::REGISTRATION)->latest('id')->first();

        if ($review) {
            $this->decide->execute($review, $actor, true);
        } else {
            DB::transaction(fn () => $this->activate->execute(
                Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id),
                $actor,
            ));
        }
    }
}
