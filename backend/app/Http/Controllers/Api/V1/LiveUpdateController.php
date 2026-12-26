<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Pharmacy\OwnerChangeIndex;
use App\Enums\MembershipRole;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReservationNotification;
use App\Models\ReservationSandboxPayment;
use App\Models\ReviewRequest;
use App\Support\PortalAccess;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class LiveUpdateController
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $role = PortalAccess::role($user);
        abort_unless($role, 403);

        $bookings = Reservation::query();
        $versions = [];
        if ($role === 'customer') {
            $bookings->where('user_id', $user->id);
            $versions['notifications'] = $this->signature(
                ReservationNotification::where('user_id', $user->id), 'id, read_at, dismissed_at, event'
            );
        } else {
            $sites = Pharmacy::query();
            $items = InventoryItem::query();
            if ($role === 'owner') {
                $ids = $user->memberships()->where('role', MembershipRole::Owner->value)
                    ->where('is_active', true)->pluck('pharmacy_id');
                $sites->whereIn('id', $ids);
                $items->whereIn('pharmacy_id', $ids);
                $bookings->whereIn('pharmacy_id', $ids);
            }
            if ($role === 'owner' && OwnerChangeIndex::enabled()) {
                $versions['inventory'] = OwnerChangeIndex::heads($ids, 'inventory');
                $versions['reservations'] = OwnerChangeIndex::heads($ids, 'reservations');
            } else {
                $batches = InventoryBatch::whereIn('inventory_item_id', (clone $items)->select('id'));
                $versions['inventory'] = [
                    $this->signature($items, 'id, updated_at, selling_price, is_listed'),
                    $this->signature($batches, 'id, updated_at, quantity_on_hand, quantity_held, status, expiry_date'),
                    InventoryMovement::whereIn('batch_id', (clone $batches)->select('id'))->max('id'),
                ];
            }
            $versions['sites'] = $this->signature($sites, 'id, updated_at, status');
        }

        if (! isset($versions['reservations'])) {
            $payments = ReservationSandboxPayment::whereIn('reservation_id', (clone $bookings)->select('id'));
            $versions['reservations'] = [
                $this->signature($bookings, 'id, updated_at, status, prescription_id, pickup_payment_method, pickup_attempts, pharmacy_score, attention_reason'),
                $this->signature($payments, 'id, updated_at, paid_at, expiry_refund_status'),
                $role === 'customer' ? $this->signature(
                    ReservationNotification::where('user_id', $user->id)->whereIn('event', ['payment_failed', 'refund_started']),
                    'id, event'
                ) : null,
            ];
        }
        if ($role !== 'customer') {
            $versions['dashboard'] = [
                $versions['reservations'], $versions['inventory'], $versions['sites'],
                $role === 'admin' ? $this->signature(ReviewRequest::query(), 'id, status, decided_at') : null,
            ];
        }

        return response()->json([
            'account' => $user->id,
            'versions' => array_map(fn ($value) => hash_hmac('sha256', json_encode($value, JSON_THROW_ON_ERROR), config('app.key')), $versions),
        ])->header('Cache-Control', 'private, no-store');
    }

    // Include state fields because multiple transitions can share the same second.
    // Columns are fixed above. Only aggregate values leave MySQL.
    private function signature(Builder $rows, string $columns): object
    {
        return (clone $rows)->toBase()
            ->selectRaw("COUNT(*) AS n, SUM(CRC32(CONCAT_WS('|', $columns))) AS checksum_value")
            ->first();
    }
}
