<?php

namespace App\Actions\Pharmacy;

use App\Models\AuditLog;
use App\Models\Pharmacy;
use App\Models\User;

class RecordPharmacyActivityAction
{
    public function execute(User $actor, Pharmacy $pharmacy, string $action, ?array $previous = null): void
    {
        AuditLog::forceCreate([
            'actor_id' => $actor->id,
            'action' => $action,
            'subject_type' => Pharmacy::class,
            'subject_id' => $pharmacy->id,
            'old_values' => $previous,
            'new_values' => $action === 'pharmacy.deleted' ? null : [
                'name_en' => $pharmacy->name_en,
                'status' => $pharmacy->status->value,
            ],
            'created_at' => now(),
        ]);
    }
}
