<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\OrderOwnerPage;
use App\Actions\Pharmacy\ReadOwnerTable;
use App\Actions\Reservation\CancelReservationAction;
use App\Actions\Reservation\CompleteReservationAction;
use App\Actions\Reservation\ReadReservationWeek;
use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\BatchAllocationStatus;
use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\CompleteReservationRequest;
use App\Http\Requests\Api\V1\Admin\ReviewReservationRequest;
use App\Http\Resources\Api\V1\Admin\ReservationBookerResource;
use App\Http\Resources\Api\V1\Admin\ReservationResource;
use App\Models\AuditLog;
use App\Models\Reservation;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminReservationController extends Controller
{
    public function index(Request $request, ReadReservationWeek $week, ReadOwnerTable $table): AnonymousResourceCollection|JsonResponse
    {
        $ownerView = $request->routeIs('api.v1.pharmacy-operations.*');
        $filters = $request->validate([
            'reference' => $ownerView ? ['sometimes', 'regex:/^[0-9]{1,20}$/D'] : ['prohibited'],
            'status' => ['nullable', Rule::enum(ReservationStatus::class)],
            'pharmacy_id' => ['nullable', 'integer', 'min:1', 'exists:pharmacies,id'],
            'governorate' => ['nullable', Rule::in(array_keys(config('jordan')))],
            'search' => ['nullable', 'string', 'max:150'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'date_basis' => $ownerView ? ['prohibited'] : ['nullable', Rule::in(['created', 'completed'])],
            'has_service_fee' => $ownerView ? ['prohibited'] : ['sometimes', 'boolean'],
            'deadline' => ['nullable', Rule::in($ownerView ? ['upcoming', 'awaiting_response'] : ['upcoming'])],
            'view' => ['nullable', Rule::in($ownerView ? ['week', 'pending_codes', 'priorities', 'table', 'window'] : ['bookers', 'week'])],
            'day' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'customer_id' => $ownerView ? ['prohibited'] : ['nullable', 'integer', 'min:1'],
            'issue' => $ownerView ? ['nullable', Rule::in(['blocked_stock'])] : ['prohibited'],
            'payment' => ['nullable', Rule::in(['card', 'cash', 'awaiting', 'refunded', 'processing', 'review'])],
            'include_priorities' => $ownerView ? ['sometimes', 'boolean'] : ['prohibited'],
            'today' => $ownerView ? ['sometimes', 'boolean'] : ['prohibited'],
        ]);

        $bookers = ($filters['view'] ?? null) === 'bookers';
        $bookerSearch = $bookers || isset($filters['customer_id']);
        $reservations = Reservation::query()->with($ownerView ? 'pharmacy:id,name_en,status' : 'pharmacy:id,name_en,name_ar,governorate');

        if (! $ownerView && isset($filters['pharmacy_id'])) {
            $reservations->where('pharmacy_id', $filters['pharmacy_id']);
        }

        if (! $ownerView && isset($filters['customer_id'])) {
            $reservations->where('user_id', $filters['customer_id']);
        }

        if ($ownerView) {
            $ownedIds = $request->attributes->get('owner_pharmacy_ids');
            $reservations->when($ownedIds,
                fn (Builder $query) => $query->whereIn('pharmacy_id', $ownedIds),
                fn (Builder $query) => $query->where('pharmacy_id', $filters['pharmacy_id']));

            if (isset($filters['reference'])) {
                $needle = '%'.$filters['reference'].'%';
                $reservations->where(function (Builder $query) use ($needle): void {
                    $query->where('reservations.id', 'like', $needle)->orWhere('code', 'like', $needle)
                        ->orWhereHas('items', fn (Builder $item) => $item->where('medicine_name_snapshot', 'like', '%#%')
                            ->orWhereHas('inventoryItem.medicine', fn (Builder $medicine) => $medicine
                                ->where('name_en', 'like', '%#%')->orWhere('name_ar', 'like', '%#%')));
                });
            }

            if (($filters['view'] ?? null) === 'pending_codes') {
                $codes = $reservations->without('pharmacy')
                    ->where('status', ReservationStatus::Pending->value)
                    ->orderBy('id')
                    ->paginate(AdminPageSize::fromRequest($request, 5000), ['id', 'code', 'status']);

                return response()->json(['data' => $codes->items(), 'last_page' => $codes->lastPage()]);
            }

            $reservations
                ->with(['pharmacy:id,name_en,governorate,status', 'items.inventoryItem.medicine',
                    'sandboxPayment:id,reservation_id,paid_at,expiry_refund_status,usd_cents'])
                ->withSum(['allocations as held_quantity' => fn (Builder $query) => $query
                    ->where('batch_allocations.status', BatchAllocationStatus::Held->value)], 'quantity');
        }

        $review = fn (Builder $payment) => $payment->whereIn('expiry_refund_status', ['partial', 'requires_action', 'failed', 'canceled']);
        $reviewCount = ! $ownerView && ! isset($filters['view'])
            ? (clone $reservations)->whereHas('sandboxPayment', $review)->count() : null;
        $paid = fn (Builder $payment) => $payment->whereNotNull('paid_at');
        match ($filters['payment'] ?? null) {
            'card' => $reservations->whereHas('sandboxPayment', $paid),
            'cash' => $reservations->where('status', ReservationStatus::Completed->value)
                ->whereDoesntHave('sandboxPayment', $paid)
                ->where(fn (Builder $q) => $q->whereNull('pickup_payment_method')->orWhere('pickup_payment_method', '!=', 'card')),
            'awaiting' => $reservations->where('status', ReservationStatus::Confirmed->value)
                ->where('pickup_payment_method', 'card')->where('pickup_deadline', '>', now())
                ->whereDoesntHave('sandboxPayment', $paid),
            'refunded' => $reservations->whereHas('sandboxPayment', fn (Builder $q) => $q->where('expiry_refund_status', 'succeeded')),
            'processing' => $reservations->whereHas('sandboxPayment', fn (Builder $q) => $q->where('expiry_refund_status', 'pending')),
            'review' => $reservations->whereHas('sandboxPayment', $review),
            default => null,
        };

        if ($request->boolean('today')) {
            $day = CarbonImmutable::today(AmmanDates::ZONE);
            $reservations->where(fn (Builder $open) => $open->where('status', ReservationStatus::Pending->value)
                ->orWhere(fn (Builder $pickups) => $pickups->where('status', ReservationStatus::Confirmed->value)
                    ->where('pickup_deadline', '>=', $day->utc())->where('pickup_deadline', '<', $day->addDay()->utc())));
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

        $byCompletion = ($filters['date_basis'] ?? null) === 'completed';
        if ($byCompletion) {
            $reservations->where('status', ReservationStatus::Completed->value);
        }
        if ($request->boolean('has_service_fee')) {
            $reservations->where('status', ReservationStatus::Completed->value)
                ->where('pricing_currency', 'JOD')->whereNotNull('service_fee');
        }
        AmmanDates::filter($reservations, $byCompletion ? 'status_changed_at' : 'created_at', $filters);

        if (isset($filters['search'])) {
            $pattern = '%'.strtr($filters['search'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $id = ltrim($filters['search'], '#');
            $reservations->where(function (Builder $query) use ($pattern, $ownerView, $id, $bookerSearch): void {
                $query->whereRaw("code LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereHas('pharmacy', fn (Builder $pharmacy) => $pharmacy
                        ->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]));
                if (! $ownerView && ctype_digit($id) && strlen($id) <= 19) {
                    $query->orWhere('id', (int) $id);
                    if ($bookerSearch) {
                        $query->orWhere('user_id', (int) $id);
                    }
                }
                if ($bookerSearch) {
                    $query->orWhereHas('user', fn (Builder $user) => $user->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));
                }
                if ($ownerView) {
                    $query->orWhereHas('items', fn (Builder $item) => $item->whereRaw("medicine_name_snapshot LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereHas('inventoryItem.medicine', fn (Builder $medicine) => $medicine
                            ->whereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern])
                            ->orWhereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])));
                }
            });
        }

        if (($filters['view'] ?? null) === 'week') {
            return $week->execute($reservations, $request, $filters['day'] ?? null, $ownerView);
        }

        if ($ownerView && ($filters['view'] ?? null) === 'table') {
            return $table->reservations($reservations);
        }

        if ($bookers) {
            return $this->bookers($request, $reservations);
        }

        if (! $ownerView) {
            $reservations->with('sandboxPayment:id,reservation_id,paid_at,expiry_refund_status,usd_cents');
        }

        $reservations = AdminTableSort::apply($request, $reservations, [
            'code' => 'code',
            ...($ownerView ? [] : [
                'reservation' => 'id',
                'booked_at' => $byCompletion ? 'status_changed_at' : 'created_at',
                'pharmacy_ar' => DB::raw('(SELECT name_ar FROM pharmacies WHERE pharmacies.id = reservations.pharmacy_id)'),
            ]),
            ...(!$ownerView || ($filters['view'] ?? null) === 'window' ? [
                'payment' => DB::query()->selectRaw("COALESCE(
                    (SELECT CASE expiry_refund_status
                        WHEN 'succeeded' THEN 'card_refunded'
                        WHEN 'partial' THEN 'card_partially_refunded'
                        ELSE 'card_paid' END
                     FROM reservation_sandbox_payments
                     WHERE reservation_id = reservations.id AND paid_at IS NOT NULL),
                    CASE
                        WHEN reservations.pickup_payment_method = 'card' THEN CASE
                            WHEN reservations.status = ? AND reservations.pickup_deadline > ? THEN 'card_pending'
                            ELSE 'card_unpaid' END
                        WHEN reservations.status = ? THEN 'cash_paid'
                    END
                )", [ReservationStatus::Confirmed->value, now(), ReservationStatus::Completed->value]),
            ] : []),
            'pharmacy' => \Illuminate\Support\Facades\DB::raw('(SELECT name_en FROM pharmacies WHERE pharmacies.id = reservations.pharmacy_id)'),
            'status' => 'status',
            'deadline' => \Illuminate\Support\Facades\DB::raw("CASE WHEN status = 'pending' OR (status = 'expired' AND pickup_deadline IS NULL) THEN response_deadline WHEN status IN ('confirmed', 'expired') THEN pickup_deadline END"),
        ]);

        if ($ownerView && ($filters['view'] ?? null) === 'window') {
            OrderOwnerPage::apply($reservations, $request, false);
        } elseif ($ownerView && ($filters['view'] ?? null) === 'priorities') {
            $deadline = "CASE WHEN status = 'pending' THEN response_deadline ELSE pickup_deadline END";
            $reservations->reorder()->orderByRaw("($deadline) IS NULL, $deadline, id");
        } else {
            $reservations->latest('id');
        }

        $page = $reservations->paginate(AdminPageSize::fromRequest($request, 10))->withQueryString();
        if ($ownerView && $request->boolean('include_priorities')) {
            $page->getCollection()
                ->filter(fn (Reservation $reservation) => $reservation->pharmacyDocumentWindowOpen())
                ->load('prescription:id,user_id,image_path,picker_id_path,image_deleted_at');
        }

        return ReservationResource::collection($page)->additional($reviewCount === null ? [] : ['refund_reviews' => $reviewCount]);
    }

    private function bookers(Request $request, Builder $reservations): AnonymousResourceCollection
    {
        $bookers = $reservations->reorder()->withOnly('user:id,name,anonymized_at')->select('user_id')
            ->selectRaw('MAX(created_at) as last_reserved_at, COUNT(*) as reservation_count')
            ->groupBy('user_id')->withCasts(['last_reserved_at' => 'datetime']);

        $bookers = AdminTableSort::apply($request, $bookers, [
            'name' => DB::raw('(SELECT name FROM users WHERE users.id = reservations.user_id)'),
            'latest' => 'last_reserved_at',
            'count' => 'reservation_count',
        ]);

        return ReservationBookerResource::collection($bookers->orderByDesc('last_reserved_at')->orderBy('user_id')
            ->paginate(AdminPageSize::fromRequest($request, 10))->withQueryString());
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
        $reservation->load(['user:id,name,anonymized_at', 'sandboxPayment:id,reservation_id,paid_at,expiry_refund_status,usd_cents']);
        $reservation->setAttribute('admin_status_history', $this->statusHistory($reservation));

        return $this->show($reservation, $request);
    }

    public function show(Reservation $reservation, Request $request): ReservationResource
    {
        if ($request->routeIs('api.v1.pharmacy-operations.reservations.show')) {
            $reservation->load('user:id,name,email,phone,anonymized_at');
        }

        $reservation->load([
            $request->routeIs('api.v1.admin.reservations.show') ? 'pharmacy:id,name_en,name_ar,governorate' : 'pharmacy:id,name_en,status',
            'items' => fn ($query) => $query->orderBy('id'),
            'items.allocations' => fn ($query) => $query->orderBy('id'),
            'items.allocations.batch:id,batch_no',
            'items.inventoryItem.medicine',
        ]);

        if ($request->routeIs('api.v1.pharmacy-operations.*')) {
            $reservation->load(['pharmacy:id,name_en,governorate,status', 'sandboxPayment:id,reservation_id,paid_at,expiry_refund_status,usd_cents']);
            $reservation->setAttribute('owner_status_history', $this->statusHistory($reservation));
        }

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

    private function statusHistory(Reservation $reservation): \Illuminate\Support\Collection
    {
        return AuditLog::query()->where('subject_type', Reservation::class)->where('subject_id', $reservation->id)
            ->orderBy('created_at')->orderBy('id')->get(['new_values', 'created_at'])
            ->map(fn (AuditLog $event) => ['state' => $event->new_values['status'] ?? null, 'at' => $event->created_at])
            ->filter(fn (array $event) => $event['state'] !== null)->values();
    }
}
