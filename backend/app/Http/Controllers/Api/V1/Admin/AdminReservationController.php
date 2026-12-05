<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Reservation\CancelReservationAction;
use App\Actions\Reservation\CompleteReservationAction;
use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\BatchAllocationStatus;
use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\CompleteReservationRequest;
use App\Http\Requests\Api\V1\Admin\ReviewReservationRequest;
use App\Http\Resources\Api\V1\Admin\ReservationResource;
use App\Models\Reservation;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class AdminReservationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $ownerView = $request->routeIs('api.v1.pharmacy-operations.*');
        $filters = $request->validate([
            'status' => ['nullable', Rule::enum(ReservationStatus::class)],
            'pharmacy_id' => ['nullable', 'integer', 'min:1', 'exists:pharmacies,id'],
            'governorate' => ['nullable', Rule::in(array_keys(config('jordan')))],
            'search' => ['nullable', 'string', 'max:150'],
            'deadline' => ['nullable', Rule::in($ownerView ? ['upcoming', 'awaiting_response'] : ['upcoming'])],
            'issue' => $ownerView ? ['nullable', Rule::in(['blocked_stock'])] : ['prohibited'],
        ]);

        $reservations = Reservation::query()
            ->with('pharmacy:id,name_en');

        if ($ownerView) {
            $reservations->where('pharmacy_id', $filters['pharmacy_id'])
                ->withSum(['allocations as held_quantity' => fn (Builder $query) => $query
                    ->where('batch_allocations.status', BatchAllocationStatus::Held->value)], 'quantity');
        }

        if (($filters['issue'] ?? null) === 'blocked_stock') {
            $reservations->blockedByStock();
        }

        if (isset($filters['status'])) {
            $reservations->where('status', $filters['status']);
        }

        if (isset($filters['governorate'])) {
            $reservations->whereHas('pharmacy', fn (Builder $query) => $query->where('governorate', $filters['governorate']));
        }

        if (($filters['deadline'] ?? null) === 'awaiting_response') {
            $reservations->awaitingResponse()->orderBy('response_deadline');
        } elseif (($filters['deadline'] ?? null) === 'upcoming') {
            $reservations->nearingDeadline()
                ->orderByRaw('CASE WHEN status = ? THEN response_deadline ELSE pickup_deadline END',
                    [ReservationStatus::Pending->value]);
        }

        if (isset($filters['search'])) {
            $pattern = '%'.strtr($filters['search'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $reservations->where(function (Builder $query) use ($pattern): void {
                $query->whereRaw("code LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereHas('pharmacy', fn (Builder $pharmacy) => $pharmacy
                        ->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]));
            });
        }

        $reservations = AdminTableSort::apply($request, $reservations, [
            'code' => 'code',
            'pharmacy' => \Illuminate\Support\Facades\DB::raw('(SELECT name_en FROM pharmacies WHERE pharmacies.id = reservations.pharmacy_id)'),
            'status' => 'status',
            'deadline' => \Illuminate\Support\Facades\DB::raw("CASE WHEN status = 'pending' OR (status = 'expired' AND pickup_deadline IS NULL) THEN response_deadline WHEN status IN ('confirmed', 'expired') THEN pickup_deadline END"),
        ]);

        return ReservationResource::collection($reservations->latest('id')->paginate(AdminPageSize::fromRequest($request, 10))->withQueryString());
    }

    public function update(
        ReviewReservationRequest $request,
        Reservation $reservation,
        ReviewReservationAction $review,
    ): ReservationResource {
        $reservation = $review->execute(
            $reservation,
            $request->user(),
            ReservationStatus::from($request->validated('status')),
            ReservationDeclineReason::tryFrom($request->validated('decline_reason_code') ?? ''),
            $request->validated('internal_decline_note'),
        );

        abort_if($reservation->status === ReservationStatus::Pending, 409, 'There is not enough eligible stock to confirm this reservation.');

        return $this->show($reservation, $request);
    }

    public function complete(
        CompleteReservationRequest $request,
        Reservation $reservation,
        CompleteReservationAction $action,
    ): ReservationResource {
        return $this->show($action->execute($reservation, $request->user(),
            $request->validated('pickup_code'), $request->boolean('originals_verified')), $request);
    }

    public function cancel(Request $request, Reservation $reservation, CancelReservationAction $action): ReservationResource
    {
        return $this->show($action->execute($reservation, $request->user()), $request);
    }

    public function showForAdmin(Reservation $reservation, Request $request): ReservationResource
    {
        $reservation->load('user:id,name');

        return $this->show($reservation, $request);
    }

    public function show(Reservation $reservation, Request $request): ReservationResource
    {
        $reservation->load([
            'pharmacy:id,name_en',
            'items' => fn ($query) => $query->orderBy('id'),
            'items.allocations' => fn ($query) => $query->orderBy('id'),
            'items.allocations.batch:id,batch_no',
        ]);

        if ($request->routeIs('api.v1.pharmacy-operations.*') && $reservation->status === ReservationStatus::Cancelled) {
            $reservation->load('cancellationAudit:id,subject_id,new_values');
        }

        if ($request->routeIs('api.v1.pharmacy-operations.*') && $reservation->prescription_id) {
            $reservation->load('prescription:id,user_id,image_path,picker_id_path,image_deleted_at');
        }

        $heldQuantity = $reservation->items->sum(fn ($item) => $item->allocations
            ->whereStrict('status', BatchAllocationStatus::Held)->sum('quantity'));
        $reservation->setAttribute('held_quantity', $heldQuantity);

        return ReservationResource::make($reservation);
    }
}
