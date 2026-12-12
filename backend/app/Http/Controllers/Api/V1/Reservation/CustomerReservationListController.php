<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\PrescriptionReservationHistory;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Models\User;
use App\Support\CustomerCancellation;
use App\Support\StripeReservationSandbox;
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
        $filter = $request->validate(['status' => ['sometimes', 'in:all,active,past']]);
        $active = [ReservationStatus::Pending, ReservationStatus::Confirmed];
        $groups = [];
        $rootById = [];
        $rows = Reservation::query()->where('user_id', $user->id)
            ->orderBy('id')->get(['id', 'user_id', 'continued_from_reservation_id', 'status', 'pharmacy_id',
                'code', 'created_at', 'prescription_remainder', 'response_deadline', 'pickup_deadline', 'decline_reason_code',
                'subtotal', 'service_fee', 'pricing_currency', 'pickup_payment_method']);

        foreach ($rows as $reservation) {
            $root = $rootById[$reservation->continued_from_reservation_id] ?? $reservation->id;
            $rootById[$reservation->id] = $root;
            $groups[$root][] = $reservation;
        }

        $status = $filter['status'] ?? 'active';
        $matches = collect($groups)->map(fn (array $group) => collect($group))
            ->filter(fn ($group) => $status === 'all' || $group->contains(fn (Reservation $reservation) =>
                in_array($reservation->status, $active, true)) === ($status === 'active'))
            ->sortByDesc(fn ($group) => $group->last()->id)->values();
        $page = LengthAwarePaginator::resolveCurrentPage();
        $perPage = 10;
        $pageGroups = $matches->forPage($page, $perPage)->values();
        $pageReservations = new EloquentCollection($pageGroups->collapse()->all());
        $pageReservations->load([
            'pharmacy:id,name_en,name_ar,status,phone,license_no',
            'items:id,reservation_id,inventory_item_id,medicine_name_snapshot,quantity',
            'items.inventoryItem.medicine:id,name_ar',
            'sandboxPayment:id,reservation_id,expires_at,paid_at,usd_cents,stripe_session_id,expiry_refund_status',
        ]);
        $pageReservations->where('status', ReservationStatus::Cancelled)
            ->load('cancellationAudit:id,subject_id,new_values');

        $data = $pageGroups->map(function ($chain) use ($history, $user): array {
            $first = $chain->first();
            $latest = $chain->last();
            $remaining = $history->remaining($chain)['items'] ?? [];
            $data = $this->summary($first, $user) + [
                'can_resume_prescription' => $remaining !== [],
                'standalone_retry' => $chain->count() === 1 && $first->status->isUnfulfilled(),
            ];

            if ($chain->count() > 1) {
                $data += [
                    'linked_reservations' => $chain->map(fn (Reservation $reservation) => $this->summary($reservation, $user))->all(),
                    'remaining_items' => $remaining,
                    'resume_from_id' => $remaining !== [] ? $latest->id : null,
                ];
            }

            return $data;
        });

        return response()->json((new LengthAwarePaginator($data, $matches->count(), $perPage, $page, [
            'path' => $request->url(), 'query' => $request->query(),
        ]))->toArray() + ['cancellation_reasons' => CustomerCancellation::REASONS],
            headers: ['Cache-Control' => 'private, no-store']);
    }

    private function summary(Reservation $reservation, User $user): array
    {
        return [
            'id' => $reservation->id,
            'code' => $reservation->code,
            'status' => $reservation->status,
            'payment_status' => $reservation->paymentStatus(),
            'pharmacy' => $reservation->pharmacy?->name_en,
            'pharmacy_ar' => $reservation->pharmacy?->name_ar,
            'pharmacy_contact_url' => $reservation->pharmacy?->contactPhone() !== null
                ? route('customer.pharmacies.profile', $reservation->pharmacy, absolute: false)
                : null,
            'created_at' => $reservation->created_at,
            'pricing' => $reservation->pricing(),
            'items' => $reservation->items->map(fn ($item) => [
                'medicine_name_snapshot' => $item->medicine_name_snapshot,
                'medicine_name_ar' => $item->inventoryItem?->medicine?->name_ar,
                'quantity' => $item->quantity,
            ])->all(),
            'payment' => $this->paymentSummary($reservation),
            'stripe_sandbox' => $reservation->status === ReservationStatus::Confirmed
                ? StripeReservationSandbox::summary($reservation, $user)
                : null,
            'pickup_code_state' => StripeReservationSandbox::pickupCodeState($reservation, $user),
            'customer_cancellation' => CustomerCancellation::availability($reservation),
            'customer_cancellation_reason' => $reservation->relationLoaded('cancellationAudit')
                ? ($reservation->cancellationAudit?->new_values['customer_cancellation_reason'] ?? null)
                : null,
            'decline_reason_code' => $reservation->decline_reason_code,
            'decline_message' => $reservation->customerDeclineMessage(),
            'receipt_url' => $reservation->status === ReservationStatus::Completed
                ? route('api.v1.reservations.receipt', ['reservation' => $reservation->id], absolute: false)
                : null,
        ];
    }

    private function paymentSummary(Reservation $reservation): ?array
    {
        $payment = $reservation->sandboxPayment;
        $stripePaid = $payment?->paid_at !== null;
        if (! $stripePaid && $reservation->status->isUnfulfilled()) {
            return null;
        }

        $pricing = $reservation->pricing();

        return [
            'method' => $stripePaid ? 'stripe_test' : 'pay_at_pickup',
            'stripe_amount_usd' => $stripePaid ? number_format($payment->usd_cents / 100, 2, '.', '') : null,
            'reservation_total' => $pricing['total'] ?? null,
            'reservation_currency' => $pricing['currency'] ?? null,
        ];
    }
}
