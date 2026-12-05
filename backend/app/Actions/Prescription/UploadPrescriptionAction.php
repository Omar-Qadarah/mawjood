<?php

namespace App\Actions\Prescription;

use App\Models\Prescription;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Throwable;

class UploadPrescriptionAction
{
    public function execute(User $customer, UploadedFile $image, ?UploadedFile $pickerId = null): Prescription
    {
        $disk = Storage::disk('prescriptions');
        $path = null;
        $idPath = null;

        try {
            $path = $disk->putFile('', $image, 'private');
            $idPath = $pickerId ? $disk->putFile('', $pickerId, 'private') : null;
            abort_if(! $path || ($pickerId && ! $idPath), 503, 'Could not save the pickup documents.');

            return Prescription::create([
                'user_id' => $customer->id,
                'image_path' => $path,
                'picker_id_path' => $idPath,
                'status' => 'uploaded',
                'delete_after' => now()->addDays(config('prescriptions.retention_days')),
            ]);
        } catch (Throwable $exception) {
            try {
                $disk->delete(array_values(array_filter([$path, $idPath])));
            } catch (Throwable $cleanupFailure) {
                report($cleanupFailure);
            }

            throw $exception;
        }
    }
}
