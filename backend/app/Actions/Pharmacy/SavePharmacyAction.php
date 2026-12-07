<?php

namespace App\Actions\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SavePharmacyAction
{
    public function __construct(private RecordPharmacyActivityAction $activity) {}

    public function execute(Pharmacy $pharmacy, array $data, User $actor): Pharmacy
    {
        return DB::transaction(function () use ($pharmacy, $data, $actor): Pharmacy {
            $creating = ! $pharmacy->exists;
            $ownerEmail = $data['owner_email'] ?? null;
            unset($data['owner_email']);
            $owner = null;
            if ($ownerEmail !== null) {
                $owner = User::query()->where('email', $ownerEmail)->where('platform_role', PlatformRole::Customer->value)
                    ->where('is_active', true)->whereNull('anonymized_at')->lockForUpdate()->first();
            }
            if (($creating || $ownerEmail !== null) && $owner === null) {
                throw ValidationException::withMessages(['owner_email' => 'Enter the email of an existing active customer account.']);
            }

            if (! $creating) {
                $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
            }
            $previous = $creating ? null : ['name_en' => $pharmacy->name_en, 'status' => $pharmacy->status->value];
            if (array_key_exists('status', $data)) {
                $pharmacy->status = PharmacyStatus::from($data['status']);
                unset($data['status']);
            }

            $pharmacy->fill($data);
            $changed = $creating || $pharmacy->isDirty();
            if ($changed) {
                $pharmacy->save();
            }

            if ($owner !== null) {
                $membership = $pharmacy->memberships()->firstOrNew(['user_id' => $owner->id]);
                $membership->role = MembershipRole::Owner;
                $membership->is_active = true;
                $membership->save();
            }

            abort_unless($pharmacy->memberships()->activeOwners()->exists(), 409, 'Assign an active owner to this pharmacy before saving.');

            if ($changed) {
                $this->activity->execute($actor, $pharmacy, $creating ? 'pharmacy.created' : 'pharmacy.updated', $previous);
            }

            return $pharmacy->refresh();
        });
    }
}
