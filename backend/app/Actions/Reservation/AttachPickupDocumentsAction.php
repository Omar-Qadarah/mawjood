<?php

namespace App\Actions\Reservation;

use App\Models\Prescription;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AttachPickupDocumentsAction
{
    public function execute(Reservation $reservation, User $user, int $prescriptionId): Reservation
    {
        return DB::transaction(function () use ($reservation, $user, $prescriptionId): Reservation {
            User::query()->lockForUpdate()->findOrFail($user->id, ['id']);
            $reservation = Reservation::query()->where('user_id', $user->id)->lockForUpdate()->findOrFail($reservation->id);
            abort_unless($reservation->pharmacyDocumentWindowOpen() && $reservation->requiresPickupDocuments(), 409,
                'This reservation cannot accept pickup documents.');
            if ($reservation->hasPickupDocuments()) {
                return $reservation->load('items');
            }
            $prescription = Prescription::query()->where('user_id', $user->id)->lockForUpdate()->find($prescriptionId);
            if (! $prescription?->hasPickupDocuments()) {
                throw ValidationException::withMessages(['prescription_id' => 'Upload both pickup documents.']);
            }

            $reservation->forceFill(['prescription_id' => $prescription->id, 'pickup_documents_required' => true])->save();
            $prescription->update(['delete_after' => now()]);

            return $reservation->load('items', 'prescription');
        }, attempts: 3);
    }
}
