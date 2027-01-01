<?php

namespace App\Actions\Prescription;

use App\Actions\Reservation\PrescriptionReservationHistory;
use App\Models\Prescription;
use App\Models\Reservation;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class PurgePrescriptionImageAction
{
    public function __construct(private PrescriptionReservationHistory $history) {}

    public function afterReservationCloses(Reservation $reservation): void
    {
        DB::afterCommit(function () use ($reservation): void {
            rescue(function () use ($reservation): void {
                $ids = $this->history->group($reservation)->pluck('prescription_id')->filter()->unique();
                if ($ids->isEmpty()) {
                    return;
                }

                $documents = Prescription::query()->where('user_id', $reservation->user_id)
                    ->whereKey($ids->all())->whereNotNull('picker_id_path')->pluck('id');

                foreach ($documents as $id) {
                    $this->execute($id, $reservation->user_id, now());
                }
            });
        });
    }

    public function execute(int $id, int $userId, CarbonInterface $cutoff): bool
    {
        return DB::transaction(function () use ($id, $userId, $cutoff): bool {
            // Reservation creation locks the same customer before looking up the prescription.
            User::query()->lockForUpdate()->findOrFail($userId, ['id']);
            $prescription = Prescription::query()->where('user_id', $userId)
                ->dueForImagePurge($cutoff)->lockForUpdate()->find($id);

            if ($prescription === null || $prescription->activeReservations()->exists()) {
                return false;
            }

            // An older or OTC sibling can be active without a direct link to these uploads.
            if ($prescription->picker_id_path !== null && Reservation::query()->where('user_id', $userId)
                ->where('prescription_id', $id)->get()->contains(
                fn (Reservation $linked) => $this->history->group($linked)
                    ->contains(fn (Reservation $member) => $member->acceptsPickupDocuments())
            )) {
                return false;
            }

            $disk = Storage::disk('prescriptions');
            // Missing files can be reconciled if an earlier purge ran before the database committed.
            foreach (array_filter([$prescription->image_path, $prescription->picker_id_path]) as $path) {
                if ($disk->exists($path) && ! $disk->delete($path)) {
                    throw new RuntimeException('Could not purge pickup documents for prescription '.$id.'.');
                }
            }

            $now = now();
            $prescription->forceFill(['image_path' => null, 'picker_id_path' => null, 'image_deleted_at' => $now])->save();
            DB::table('audit_logs')->insert([
                'actor_id' => null,
                'action' => 'prescription.image_purged',
                'subject_type' => Prescription::class,
                'subject_id' => $id,
                'created_at' => $now,
            ]);

            return true;
        }, attempts: 3);
    }
}
