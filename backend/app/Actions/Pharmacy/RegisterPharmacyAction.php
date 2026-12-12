<?php
namespace App\Actions\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class RegisterPharmacyAction
{
    public function __construct(
        private RecordPharmacyActivityAction $activity,
        private SubmitReviewRequestAction $submitReview,
    ) {}

    public function execute(User $user, array $data): Pharmacy
    {
        return DB::transaction(function () use ($user, $data) {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless($user->is_active && $user->anonymized_at === null && $user->platform_role === PlatformRole::Customer, 403);
            $pharmacy = Pharmacy::create(array_intersect_key($data, array_flip(PharmacyReviewData::FIELDS)));

            $membership = new Membership();

            $membership->user_id = $user->id;
            $membership->pharmacy_id = $pharmacy->id;
            $membership->role = MembershipRole::Owner;
            $membership->is_active = true;

            $membership->save();
            $this->activity->execute($user, $pharmacy, 'pharmacy.registered');
            $this->submitReview->execute($user, $pharmacy, ReviewRequest::REGISTRATION, $data);

            if (isset($data['insurance_suggestion'])) {
                $this->submitReview->execute($user, $pharmacy, ReviewRequest::INSURANCE, ['name' => $data['insurance_suggestion']]);
            }

            return $pharmacy->refresh();

        });
    }
}
