<?php

namespace App\Actions\Pharmacy;

use App\Models\InventoryItem;
use App\Models\ReservationSandboxPayment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;

/** Compare authorized row versions without serializing the entire owner table. */
final class OwnerTableChanges
{
    public function restrict(Builder $query): array
    {
        if (! request()->boolean('track') || request()->integer('page', 1) !== 1) {
            return [];
        }

        if (OwnerChangeIndex::enabled()) {
            $token = request()->validate(['cursor' => ['sometimes', 'string', 'max:16384']]);

            return (new OwnerChangeIndex)->restrict($query, $token['cursor'] ?? null);
        }

        $cursor = request()->validate(['cursor' => ['sometimes', 'string', 'size:64', 'alpha_num:ascii']])['cursor'] ?? null;
        $index = (clone $query)->reorder();
        if ($index->getModel() instanceof InventoryItem) {
            // Keep the available_quantity subquery, including held and expired stock.
            $index->select(['id', 'pharmacy_id', 'medicine_id', 'updated_at', 'selling_price', 'is_listed'])
                ->withAvailableQuantity(today('Asia/Amman')->toDateString());
        } else {
            $index->select(['id', 'pharmacy_id', 'status', 'updated_at', 'subtotal', 'service_fee', 'pickup_payment_method'])
                ->addSelect(['payment' => ReservationSandboxPayment::query()
                    ->selectRaw("CONCAT_WS('|', id, updated_at, paid_at, expiry_refund_status)")
                    ->whereColumn('reservation_id', 'reservations.id')->limit(1)]);
        }

        $scope = 'owner-table:'.request()->user()->getKey().':'.$query->getModel()->getTable().':';
        $versions = [];
        foreach ($index->orderBy('id')->toBase()->cursor() as $row) {
            $versions[$row->id] = hash('xxh128', serialize($row));
        }

        $previous = $cursor ? Cache::get($scope.$cursor) : null;
        $next = hash('sha256', serialize($versions));
        Cache::put($scope.$next, $versions, now()->addMinutes(10));
        if (! is_array($previous)) {
            return ['cursor' => $next];
        }

        $changed = array_keys(array_diff_assoc($versions, $previous));
        if (count($changed) > 2500) {
            return ['cursor' => $next];
        }

        $query->whereKey($changed);

        return ['cursor' => $next, 'delta' => true, 'removed' => array_keys(array_diff_key($previous, $versions))];
    }
}
