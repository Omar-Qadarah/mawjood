<?php

namespace App\Actions\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Models\InsuranceCompany;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SavePharmacyAction
{
    public function __construct(private RecordPharmacyActivityAction $activity) {}

    public function execute(Pharmacy $pharmacy, array $data, User $actor): Pharmacy
    {
        return DB::transaction(function () use ($pharmacy, $data, $actor): Pharmacy {
            $creating = ! $pharmacy->exists;
            $insurerIds = $data['insurer_ids'] ?? null;
            unset($data['insurer_ids']);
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
            $previous = $creating ? null : AuditActivity::snapshot($pharmacy);
            if (! $creating && ($data['status'] ?? null) === PharmacyStatus::Active->value) {
                $registrationStatus = $pharmacy->reviewRequests()->where('type', ReviewRequest::REGISTRATION)
                    ->latest('id')->value('status');
                abort_if($registrationStatus !== null && $registrationStatus !== ReviewRequest::APPROVED,
                    409, 'Approve the pharmacy registration from its review request.');
            }
            if (array_key_exists('status', $data)) {
                $pharmacy->status = PharmacyStatus::from($data['status']);
                unset($data['status']);
            }

            $pharmacy->fill($data)->forceFill(array_intersect_key($data, array_flip(PharmacyReviewData::PHOTOS)));
            $changed = $creating || $pharmacy->isDirty();
            if ($changed) {
                $pharmacy->save();
            }

            if ($insurerIds !== null) {
                $active = InsuranceCompany::query()->whereKey($insurerIds)->where('is_active', true)
                    ->orderBy('id')->lockForUpdate()->pluck('id')->all();
                abort_unless(count($active) === count($insurerIds), 409, 'An insurance company is no longer active.');
                $inactive = $pharmacy->insuranceCompanies()->where('insurance_companies.is_active', false)
                    ->pluck('insurance_companies.id')->all();
                $insurerChanges = $pharmacy->insuranceCompanies()->sync([...$inactive, ...$active]);
                $changed = $changed || $insurerChanges['attached'] !== [] || $insurerChanges['detached'] !== [];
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
