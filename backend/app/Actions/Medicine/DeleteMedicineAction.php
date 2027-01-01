<?php

namespace App\Actions\Medicine;

use App\Models\Medicine;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

final class DeleteMedicineAction
{
    public function execute(User $actor, Medicine $medicine): void
    {
        try {
            $photoPath = DB::transaction(function () use ($medicine, $actor): ?string {
                $medicine = Medicine::query()->lockForUpdate()->findOrFail($medicine->getKey());
                abort_if($medicine->inventoryItems()->exists(), 409, 'This medicine package has pharmacy inventory. Its catalog record must be kept.');
                $previous = AuditActivity::snapshot($medicine);
                $medicine->ingredients()->delete();
                $medicine->delete();
                AuditActivity::record($actor, $medicine, 'medicine.deleted', $previous, null);

                return $medicine->package_photo_path;
            }, attempts: 3);
        } catch (QueryException $exception) {
            if (($exception->errorInfo[1] ?? null) !== 1451) {
                throw $exception;
            }

            abort(409, 'This medicine package has related stock records. Its catalog record must be kept.');
        }

        if ($photoPath) {
            Storage::disk('local')->delete($photoPath);
        }
    }
}
