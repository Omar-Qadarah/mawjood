<?php

namespace App\Actions\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class SaveAdminPharmacyAction
{
    public function __construct(private RecordPharmacyActivityAction $activity) {}

    public function execute(Pharmacy $pharmacy, array $data, User $actor): Pharmacy
    {
        return DB::transaction(function () use ($pharmacy, $data, $actor): Pharmacy {
            $creating = ! $pharmacy->exists;
            if (! $creating) {
                $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
            }
            $previous = $creating ? null : ['name_en' => $pharmacy->name_en, 'status' => $pharmacy->status->value];
            if (array_key_exists('status', $data)) {
                $pharmacy->status = PharmacyStatus::from($data['status']);
                unset($data['status']);
            }

            $pharmacy->fill($data);
            if ($creating || $pharmacy->isDirty()) {
                $pharmacy->save();
                $this->activity->execute($actor, $pharmacy, $creating ? 'pharmacy.created' : 'pharmacy.updated', $previous);
            }

            return $pharmacy->refresh();
        });
    }
}
