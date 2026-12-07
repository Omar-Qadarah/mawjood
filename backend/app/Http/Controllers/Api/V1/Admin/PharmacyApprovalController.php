<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\RecordPharmacyActivityAction;
use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class PharmacyApprovalController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy, RecordPharmacyActivityAction $activity): Response
    {
        DB::transaction(function () use ($request, $pharmacy, $activity): void {
            $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
            abort_unless($pharmacy->status === PharmacyStatus::Pending, 409, 'This pharmacy is no longer pending. Reopen its details to see its current status.');
            abort_unless($pharmacy->memberships()->activeOwners()->exists(), 409, 'Assign an active owner to this pharmacy before approving it.');

            $pharmacy->status = PharmacyStatus::Active;
            $pharmacy->save();
            $activity->execute($request->user(), $pharmacy, 'pharmacy.approved', [
                'name_en' => $pharmacy->name_en,
                'status' => PharmacyStatus::Pending->value,
            ]);
        });

        return response()->noContent();
    }
}
