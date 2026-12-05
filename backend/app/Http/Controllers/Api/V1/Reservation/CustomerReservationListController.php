<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerReservationListController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        $filter = $request->validate(['status' => ['sometimes', 'in:active,past']]);
        $active = [ReservationStatus::Pending->value, ReservationStatus::Confirmed->value];
        $query = Reservation::query()->where('user_id', $user->id)
            ->with('pharmacy:id,name_en')->withExists('prescriptionContinuation');
        if (($filter['status'] ?? 'active') === 'active') {
            $query->whereIn('status', $active);
        } else {
            $query->whereNotIn('status', $active);
        }

        return response()->json($query->latest('id')->paginate(10)->through(fn (Reservation $reservation) => [
            'id' => $reservation->id,
            'code' => $reservation->code,
            'status' => $reservation->status,
            'pharmacy' => $reservation->pharmacy?->name_en,
            'created_at' => $reservation->created_at,
            'can_resume_prescription' => $reservation->canResumePrescription(),
        ]), headers: ['Cache-Control' => 'private, no-store']);
    }
}
