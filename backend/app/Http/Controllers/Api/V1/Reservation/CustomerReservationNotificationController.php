<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\RecordPickupReminders;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\ReservationNotification;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CustomerReservationNotificationController extends Controller
{
    public function index(Request $request, RecordPickupReminders $reminders): JsonResponse
    {
        $groups = [
            'bookings' => ['pending', 'confirmed', 'expired', 'completed', 'cancelled', 'rejected', 'pickup_reminder'],
            'payments' => ['paid', 'payment_failed'],
            'refunds' => ['refund_started', 'refund_review', 'refunded'],
        ];
        $request->validate([
            'unread' => 'sometimes|boolean', 'cursor' => 'sometimes|string|max:512',
            'category' => ['sometimes', Rule::in(array_keys($groups))],
        ]);
        $visible = $this->forCustomer($request)->whereNull('dismissed_at');
        $reminders->execute($request->user()->id);
        $page = (clone $visible)
            ->when($request->filled('category'), fn (Builder $query) => $query->whereIn('event', $groups[$request->input('category')]))
            ->when($request->boolean('unread'), fn (Builder $query) => $query->whereNull('read_at'))
            ->with([
                'reservation:id,code,pharmacy_id,status,status_changed_at,response_deadline,pickup_deadline,decline_reason_code',
                'reservation.pharmacy:id,name_en,name_ar', 'reservation.sandboxPayment:id,reservation_id,usd_cents',
            ])
            ->orderByDesc('occurred_at')->orderByDesc('id')->cursorPaginate(30);

        return $this->response([
            'data' => $page->getCollection()->map(fn (ReservationNotification $notice) => [
                'id' => $notice->id,
                'event' => $notice->event,
                'reservation_id' => $notice->reservation_id,
                'reservation_code' => $notice->reservation->code,
                'pharmacy' => $notice->reservation->pharmacy?->only(['name_ar', 'name_en']),
                'occurred_at' => $notice->occurred_at->toISOString(),
                'read' => $notice->read_at !== null,
                'deadline' => match ($notice->event) {
                    'pending' => $notice->reservation->response_deadline?->toISOString(),
                    'confirmed', 'pickup_reminder', 'paid' => $notice->reservation->pickup_deadline?->toISOString(),
                    default => null,
                },
                'decline_reason_code' => $notice->event === 'rejected' ? $notice->reservation->decline_reason_code : null,
                'amount_usd_cents' => in_array($notice->event, ['paid', 'refund_started', 'refunded'], true) ? $notice->reservation->sandboxPayment?->usd_cents : null,
                'refunded_after_expiry' => $notice->event === 'refunded'
                    && $notice->reservation->status === ReservationStatus::Expired
                    && $notice->reservation->status_changed_at?->lte($notice->occurred_at),
            ])->values(),
            'next_cursor' => $page->nextCursor()?->encode(),
            'unread_count' => (clone $visible)->whereNull('read_at')->count(),
            'has_notifications' => $visible->exists(),
        ]);
    }

    public function update(Request $request, ?string $notification = null): JsonResponse
    {
        $filters = $request->validate([
            'action' => ['required', Rule::in(['read', 'dismiss'])],
            'legacy' => [Rule::prohibitedIf($notification !== null), 'sometimes', 'array', 'list', 'min:1', 'max:100'],
            'legacy.*' => ['required', 'array:reservation_id,event'],
            'legacy.*.reservation_id' => ['required', 'integer', 'min:1'],
            'legacy.*.event' => ['required', Rule::enum(ReservationStatus::class)],
        ]);
        $owned = $this->forCustomer($request);
        if ($notification !== null) {
            (clone $owned)->findOrFail($notification);
        }
        $visible = (clone $owned)->whereNull('dismissed_at');
        $targets = clone $visible;
        if ($notification !== null) {
            $targets->whereKey($notification);
        } elseif (isset($filters['legacy'])) {
            $targets->where(function (Builder $query) use ($filters): void {
                foreach ($filters['legacy'] as $entry) {
                    $query->orWhere(fn (Builder $event) => $event
                        ->where('reservation_id', $entry['reservation_id'])->where('event', $entry['event']));
                }
            });
        }

        $read = $filters['action'] === 'read';
        if ($read) {
            $targets->whereNull('read_at');
        }

        $targets->update([
            ($read ? 'read_at' : 'dismissed_at') => now(),
            // MariaDB can implicitly update the first TIMESTAMP on every write.
            'occurred_at' => DB::raw('occurred_at'),
        ]);

        return $this->response([
            'unread_count' => (clone $visible)->whereNull('read_at')->count(),
            'has_notifications' => $visible->exists(),
        ]);
    }

    private function forCustomer(Request $request): Builder
    {
        abort_unless($request->user()->is_active, 403);

        return ReservationNotification::query()->where('user_id', $request->user()->id);
    }

    private function response(array $data): JsonResponse
    {
        return response()->json($data, headers: ['Cache-Control' => 'private, no-store']);
    }
}
