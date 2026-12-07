<?php
namespace App\Actions\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class RegisterPharmacyAction
{
    public function __construct(private RecordPharmacyActivityAction $activity) {}

    public function execute(User $user, array $data): Pharmacy
    {
        return DB::transaction(function () use ($user, $data) {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless($user->is_active && $user->anonymized_at === null && $user->platform_role === PlatformRole::Customer, 403);
            $pharmacy = Pharmacy::create($data);

            $membership = new Membership();

            $membership->user_id = $user->id;
            $membership->pharmacy_id = $pharmacy->id;
            $membership->role = MembershipRole::Owner;
            $membership->is_active = true;

            $membership->save();
            $this->activity->execute($user, $pharmacy, 'pharmacy.registered');

            return $pharmacy->refresh();

        });
    }
}
