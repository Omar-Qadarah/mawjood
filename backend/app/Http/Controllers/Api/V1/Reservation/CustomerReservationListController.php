<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\PrescriptionReservationHistory;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;

class CustomerReservationListController extends Controller
{
    public function __invoke(Request $request, PrescriptionReservationHistory $history): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        $filter = $request->validate(['status' => ['sometimes', 'in:active,past']]);
        $active = [ReservationStatus::Pending, ReservationStatus::Confirmed];
        $groups = [];
        $rootById = [];
        $rows = Reservation::query()->where('user_id', $user->id)
            ->orderBy('id')->get(['id', 'continued_from_reservation_id', 'status', 'pharmacy_id',
                'code', 'created_at', 'prescription_remainder']);

        foreach ($rows as $reservation) {
            $root = $rootById[$reservation->continued_from_reservation_id] ?? $reservation->id;
            $rootById[$reservation->id] = $root;
            $groups[$root][] = $reservation;
        }

        $wantedActive = ($filter['status'] ?? 'active') === 'active';
        $matches = collect($groups)->map(fn (array $group) => collect($group))
            ->filter(fn ($group) => $group->contains(fn (Reservation $reservation) =>
                in_array($reservation->status, $active, true)) === $wantedActive)
            ->sortByDesc(fn ($group) => $group->last()->id)->values();
        $page = LengthAwarePaginator::resolveCurrentPage();
        $perPage = 10;
        $pageGroups = $matches->forPage($page, $perPage)->values();
        (new EloquentCollection($pageGroups->collapse()->all()))
            ->load(['pharmacy:id,name_en', 'items:id,reservation_id,medicine_name_snapshot,quantity']);

        $data = $pageGroups->map(function ($chain) use ($history): array {
            $first = $chain->first();
            $latest = $chain->last();
            $remaining = $history->remaining($chain)['items'] ?? [];
            $data = $this->summary($first) + ['can_resume_prescription' => $remaining !== []];

            if ($chain->count() > 1) {
                $data += [
                    'linked_reservations' => $chain->map(fn (Reservation $reservation) => $this->summary($reservation) + [
                        'items' => $reservation->items->map->only(['medicine_name_snapshot', 'quantity']),
                    ])->all(),
                    'remaining_items' => $remaining,
                    'resume_from_id' => $remaining !== [] ? $latest->id : null,
                ];
            }

            return $data;
        });

        return response()->json(new LengthAwarePaginator($data, $matches->count(), $perPage, $page, [
            'path' => $request->url(), 'query' => $request->query(),
        ]), headers: ['Cache-Control' => 'private, no-store']);
    }

    private function summary(Reservation $reservation): array
    {
        return [
            'id' => $reservation->id,
            'code' => $reservation->code,
            'status' => $reservation->status,
            'pharmacy' => $reservation->pharmacy?->name_en,
            'created_at' => $reservation->created_at,
            'receipt_url' => $reservation->status === ReservationStatus::Completed
                ? route('api.v1.reservations.receipt', ['reservation' => $reservation->id], absolute: false)
                : null,
        ];
    }
}
