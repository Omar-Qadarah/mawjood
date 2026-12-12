<?php

namespace App\Actions\Reservation;

use App\Enums\PlatformRole;
use App\Models\InventoryItem;
use App\Models\User;
use App\Support\ReservationPricing;
use Illuminate\Validation\ValidationException;

class QuoteReservationAction
{
    public function execute(User $user, array $data): array
    {
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);

        $quantities = collect($data['items'])->pluck('quantity', 'inventory_item_id')->all();
        $items = InventoryItem::query()->with('medicine')->withAvailableQuantity(today('Asia/Amman')->toDateString())
            ->where('pharmacy_id', $data['pharmacy_id'])->where('is_listed', true)
            ->whereHas('pharmacy', fn ($query) => $query->searchable())
            ->whereKey(array_keys($quantities))->get();
        if ($items->count() !== count($quantities)) {
            throw ValidationException::withMessages(['items' => 'Choose listed items at an active pharmacy.']);
        }

        foreach ($items as $item) {
            if ($item->available_quantity < $quantities[$item->id]) {
                throw new ReservationConflict('reservation_stock_changed', 'Insufficient available stock for '.$item->medicine->name_en.'.');
            }
        }

        $quote = ReservationPricing::quote($items, $quantities);
        if ($items->contains(fn (InventoryItem $item) => $item->medicine->dispensing_class === 'prescription')) {
            $quote['pickup_documents_required'] = true;
        }

        return $quote;
    }
}

