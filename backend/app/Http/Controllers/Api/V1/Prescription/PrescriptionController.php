<?php

namespace App\Http\Controllers\Api\V1\Prescription;

use App\Actions\Prescription\UploadPrescriptionAction;
use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Prescription\StorePrescriptionRequest;
use App\Models\Prescription;
use App\Models\Reservation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PrescriptionController extends Controller
{
    public function store(StorePrescriptionRequest $request, UploadPrescriptionAction $upload): JsonResponse
    {
        $prescription = $upload->execute($request->user(), $request->file('image'), $request->file('picker_id'));

        return response()->json(['data' => [
            'id' => $prescription->id,
            'status' => $prescription->status,
            'delete_after' => $prescription->delete_after,
        ]], 201);
    }

    public function image(Request $request, Reservation $reservation, string $document = 'prescription'): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer
            && $reservation->pharmacyDocumentWindowOpen() && $user->memberships()
            ->where('pharmacy_id', $reservation->pharmacy_id)
            ->where('is_active', true)
            ->where('role', MembershipRole::Owner->value)
            ->exists(), 404);

        return $this->streamDocument($request, $reservation, $document);
    }

    public function customerImage(Request $request, Reservation $reservation, string $document = 'prescription'): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && (int) $reservation->user_id === (int) $user->id
            && $reservation->customerCancellationWindowOpen(), 404);

        return $this->streamDocument($request, $reservation, $document);
    }

    private function streamDocument(Request $request, Reservation $reservation, string $document): StreamedResponse
    {
        $prescription = Prescription::query()->where('user_id', $reservation->user_id)
            ->whereNotNull('image_path')->whereNull('image_deleted_at')->findOrFail($reservation->prescription_id);
        abort_if($prescription->picker_id_path !== null && ! $reservation->requiresPickupDocuments(), 404);
        $path = $document === 'picker-id' ? $prescription->picker_id_path : $prescription->image_path;
        abort_unless($path, 404);
        $disk = Storage::disk('prescriptions');
        abort_unless($disk->exists($path), 404);
        $stream = $disk->readStream($path);
        abort_unless(is_resource($stream), 404);

        $type = match (pathinfo($path, PATHINFO_EXTENSION)) {
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            default => 'application/octet-stream',
        };

        DB::table('audit_logs')->insert([
            'actor_id' => $request->user()->id,
            'action' => $document === 'picker-id' ? 'prescription.picker_id_viewed' : 'prescription.image_viewed',
            'subject_type' => Prescription::class,
            'subject_id' => $prescription->id,
            'new_values' => json_encode(['reservation_id' => $reservation->id, 'pharmacy_id' => $reservation->pharmacy_id], JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);

        return response()->stream(function () use ($stream): void {
            try {
                fpassthru($stream);
            } finally {
                fclose($stream);
            }
        }, 200, [
            'Content-Type' => $type,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Cross-Origin-Resource-Policy' => 'same-origin',
            'Referrer-Policy' => 'no-referrer',
        ]);
    }
}
