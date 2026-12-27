<?php

namespace App\Actions\Pharmacy;

use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

final class PublicPharmacyCatalog
{
    public function __construct(private readonly Pharmacy $pharmacy) {}

    public function query(bool $inStock, string $date): Builder
    {
        $pharmacy = $this->pharmacy;
        $listed = fn (Builder $items) => $items->where('pharmacy_id', $pharmacy->id)->where('is_listed', true);
        $catalog = Medicine::query()->publicCatalog()->whereHas('inventoryItems', $listed)
            ->withMin(['inventoryItems as pharmacy_selling_price' => $listed], 'selling_price');
        if ($inStock) {
            $catalog->whereHas('inventoryItems', fn (Builder $items) => $listed($items)->publicStock($date));
        }

        return $catalog;
    }

    public function cards(Collection $medicines, string $date): Collection
    {
        if ($medicines->isEmpty()) {
            return collect();
        }

        $stock = $this->pharmacy->inventoryItems()->publicStock($date);
        $listings = $stock->without(['medicine', 'pharmacy'])->whereIn('medicine_id', $medicines->pluck('id'))
            ->get()->keyBy('medicine_id');

        return $medicines->map(fn (Medicine $medicine) => [
            ...$medicine->only(['id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit', 'currency', 'dispensing_class']),
            'photo_url' => $medicine->publicPackagePhotoUrl(),
            'listing_id' => $listings->get($medicine->id)?->id,
            'available_quantity' => (int) $listings->get($medicine->id)?->available_quantity,
            'selling_price' => $medicine->pharmacy_selling_price,
        ]);
    }
}
