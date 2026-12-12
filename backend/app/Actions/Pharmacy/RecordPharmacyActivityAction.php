<?php

namespace App\Actions\Pharmacy;

use App\Models\Pharmacy;
use App\Models\User;
use App\Support\AuditActivity;

class RecordPharmacyActivityAction
{
    public function execute(User $actor, Pharmacy $pharmacy, string $action, ?array $previous = null): void
    {
        AuditActivity::record($actor, $pharmacy, $action, $previous,
            $action === 'pharmacy.deleted' ? null : AuditActivity::snapshot($pharmacy->refresh()));
    }
}
