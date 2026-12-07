<?php

namespace App\Actions\Pharmacy;

use App\Enums\MembershipRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;

final class RequirePharmacyOwner
{
    public static function beforeDeactivating(User $customer): void
    {
        if (! $customer->is_active) {
            return;
        }

        // Call inside the account update transaction. Lock every affected pharmacy
        // before checking alternatives so two owners cannot both leave at once.
        $memberships = $customer->memberships()->where('role', MembershipRole::Owner->value)
            ->where('is_active', true)->select('pharmacy_id');
        $pharmacies = Pharmacy::query()->whereIn('id', $memberships)->orderBy('id')->lockForUpdate()->pluck('id');
        if ($pharmacies->isEmpty()) {
            return;
        }

        $covered = Membership::query()->activeOwners()->whereIn('memberships.pharmacy_id', $pharmacies)
            ->where('memberships.user_id', '!=', $customer->id)->lockForUpdate()
            ->pluck('memberships.pharmacy_id');
        abort_if($pharmacies->diff($covered)->isNotEmpty(), 409,
            'Assign another active owner to each affected pharmacy before deactivating this account.');
    }
}
