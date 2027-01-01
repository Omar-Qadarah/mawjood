<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Requests\Api\V1\Admin\ReservationFilters;
use App\Queries\Reservation\ReservationPaymentFilter;
use App\Queries\Reservation\ReservationListFilters;
use App\Queries\Reservation\ReservationOrdering;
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
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class AdminReservationController extends Controller
{
    public function __construct(
        private readonly ReservationFilters $criteria,
        private readonly ReservationPaymentFilter $payments,
        private readonly ReservationListFilters $filter,
        private readonly ReservationOrdering $ordering,
    ) {}

    public function index(Request $request, ReadReservationWeek $week, ReadOwnerTable $table): AnonymousResourceCollection|JsonResponse
    {
        $ownerView = $request->routeIs('api.v1.pharmacy-operations.*');
        $filters = $this->criteria->validate($request, $ownerView);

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

        $reviewCount = $this->payments->apply($reservations, $filters, $ownerView);

        $byCompletion = $this->filter->apply($reservations, $request, $filters, $ownerView, $bookerSearch);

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

        $reservations = $this->ordering->apply($reservations, $request, $filters, $ownerView, $byCompletion);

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
            $request->routeIs('api.v1.admin.reservations.show') ? 'pharmacy:id,name_en,name_ar,governorate' : 'pharmacy:id,name_en,governorate,status',
            'items' => fn ($query) => $query->orderBy('id'),
            'items.allocations' => fn ($query) => $query->orderBy('id'),
            'items.allocations.batch:id,batch_no',
            'items.inventoryItem.medicine',
        ]);

        if ($request->routeIs('api.v1.pharmacy-operations.*')) {
            $reservation->load(['sandboxPayment:id,reservation_id,paid_at,expiry_refund_status,usd_cents']);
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
