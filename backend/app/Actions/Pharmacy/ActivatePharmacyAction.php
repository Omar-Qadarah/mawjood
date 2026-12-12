<?php

namespace App\Actions\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Models\Pharmacy;
use App\Models\User;
use App\Support\AuditActivity;

class ActivatePharmacyAction
{
    public function __construct(private RecordPharmacyActivityAction $activity) {}

    // The caller holds the pharmacy row lock inside its decision transaction.
    public function execute(Pharmacy $pharmacy, User $actor): void
    {
        abort_unless($pharmacy->status === PharmacyStatus::Pending, 409, 'This pharmacy is no longer pending.');
        abort_unless($pharmacy->memberships()->activeOwners()->exists(), 409, 'Assign an active owner before approving this pharmacy.');
        $previous = AuditActivity::snapshot($pharmacy);
        $pharmacy->status = PharmacyStatus::Active;
        $pharmacy->save();
        $this->activity->execute($actor, $pharmacy, 'pharmacy.approved', $previous);
    }
}
