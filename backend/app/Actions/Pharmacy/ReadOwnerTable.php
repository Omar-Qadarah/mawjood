<?php

namespace App\Actions\Pharmacy;

use App\Http\Controllers\Api\V1\Pharmacy\OwnerInventoryPhotoController;
use App\Models\InventoryItem;
use App\Models\Reservation;
use App\Models\ReservationItem;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;

/** Compact rows for local sorting and filtering, after the controller applies ownership and filters. */
final class ReadOwnerTable
{
    private const PAGE_SIZE = 2500;

    public function inventory(Builder $query): JsonResponse
    {
        $changes = (new OwnerTableChanges)->restrict($query);
        $page = $query->with([
            'medicine:id,name_en,name_ar,strength_text,pack_size,pack_unit',
            'medicine.ingredients:id,medicine_id,active_ingredient_id',
            'medicine.ingredients.activeIngredient:id,name_ar,name_en',
        ])->orderBy('pharmacy_id')->orderBy('id')->paginate(self::PAGE_SIZE);

        $disk = Storage::disk('local');
        $hasPhotos = $disk->directoryExists(OwnerInventoryPhotoController::DIRECTORY);
        $rows = $page->getCollection()->map(static function (InventoryItem $item) use ($disk, $hasPhotos): array {
            $medicine = $item->medicine;

            return [
                'id' => $item->id,
                'pharmacy_id' => $item->pharmacy_id,
                'selling_price' => $item->selling_price,
                'is_listed' => $item->is_listed,
                'available_quantity' => (int) $item->available_quantity,
                'photo_url' => $hasPhotos && $disk->exists(OwnerInventoryPhotoController::path($item))
                    ? route('api.v1.pharmacy-operations.inventory-items.photo', ['inventoryItem' => $item->id], false)
                    : null,
                'medicine' => [
                    ...$medicine->only(['id', 'name_en', 'name_ar', 'strength_text', 'pack_size', 'pack_unit']),
                    'ingredients' => $medicine->ingredients->map(static fn ($entry) => [
                        'en' => $entry->activeIngredient?->name_en, 'ar' => $entry->activeIngredient?->name_ar,
                    ]),
                ],
            ];
        });

        if (isset($changes['candidates'])) {
            $changes['removed'] = array_values(array_diff($changes['candidates'], $rows->pluck('id')->all()));
            unset($changes['candidates']);
        }

        return response()->json($changes + ['data' => $rows, 'last_page' => $page->lastPage()]);
    }

    public function reservations(Builder $query): JsonResponse
    {
        $changes = (new OwnerTableChanges)->restrict($query);
        $page = $query->select(['id', 'code', 'pharmacy_id', 'created_at', 'status', 'subtotal', 'service_fee',
            'pricing_currency', 'pickup_payment_method', 'pickup_deadline'])
            ->withOnly(['pharmacy:id,governorate', 'sandboxPayment:id,reservation_id,paid_at,expiry_refund_status'])
            ->latest('id')->paginate(self::PAGE_SIZE);

        $packages = ReservationItem::query()
            ->whereIn('reservation_id', $page->getCollection()->modelKeys())
            ->leftJoin('inventory_items', 'inventory_items.id', '=', 'reservation_items.inventory_item_id')
            ->leftJoin('medicines', 'medicines.id', '=', 'inventory_items.medicine_id')
            ->select(['reservation_id', 'quantity', 'unit_price', 'medicines.name_ar'])
            ->selectRaw('COALESCE(medicines.name_en, medicine_name_snapshot) AS name_en')
            ->toBase()->get()->groupBy('reservation_id');

        $rows = $page->getCollection()->map(static fn (Reservation $row) => [
            'id' => $row->id,
            'code' => $row->code,
            'pharmacy_id' => $row->pharmacy_id,
            'governorate' => $row->pharmacy->governorate,
            'status' => $row->status->value,
            'created_at' => $row->created_at?->toIso8601String(),
            'payment_status' => $row->paymentStatus(),
            'refund_status' => $row->sandboxPayment?->expiry_refund_status,
            'total' => $row->pricing()['total'] ?? null,
            'packages' => $packages->get($row->id, []),
        ]);

        if (isset($changes['candidates'])) {
            $changes['removed'] = array_values(array_diff($changes['candidates'], $rows->pluck('id')->all()));
            unset($changes['candidates']);
        }

        return response()->json($changes + ['data' => $rows, 'last_page' => $page->lastPage()]);
    }
}
