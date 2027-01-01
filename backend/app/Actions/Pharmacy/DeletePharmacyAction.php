<?php

namespace App\Actions\Pharmacy;

use App\Models\Pharmacy;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

final class DeletePharmacyAction
{
    public function __construct(private readonly RecordPharmacyActivityAction $activity) {}

    public function execute(Pharmacy $pharmacy, User $actor): void
    {
        try {
            DB::transaction(function () use ($pharmacy, $actor): void {
                $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
                $previous = AuditActivity::snapshot($pharmacy);
                $pharmacy->delete();
                $this->activity->execute($actor, $pharmacy, 'pharmacy.deleted', $previous);
            });
        } catch (QueryException $exception) {
            if ((int) ($exception->errorInfo[1] ?? 0) !== 1451) {
                throw $exception;
            }

            abort(409, 'This pharmacy has memberships or operational records. Suspend it to preserve them.');
        }
    }
}
