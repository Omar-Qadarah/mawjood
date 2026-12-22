<?php

namespace App\Actions\Medicine;

use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\DemoMedicinePhotos;
use Closure;
use Illuminate\Database\Eloquent\Builder;

final class FindMedicineMatchesAction
{
    /** @param Builder<Pharmacy> $pharmacies */
    public function execute(Builder $pharmacies, Closure $catalog, string $term, int $page, int $perPage = 4): array
    {
        // Use the entire filtered area, before the pharmacy list is paginated.
        $pharmacyIds = (clone $pharmacies)->reorder()->select('pharmacies.id');
        $medicineIds = $catalog(InventoryItem::query())->whereIn('pharmacy_id', $pharmacyIds)->select('medicine_id');
        $columns = ['id', 'name_ar', 'name_en', 'strength_text', 'pack_size', 'pack_unit', 'dosage_form',
            'catalog_status', 'package_photo_path', 'package_photo_removed'];
        if (DemoMedicinePhotos::enabled()) {
            $columns[] = 'demo_photos';
        }

        $prefix = strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $packs = Medicine::query()->publicCatalog()->whereIn('id', $medicineIds)
            ->with('ingredients.activeIngredient')
            ->orderByRaw("CASE WHEN name_en = ? OR name_ar = ? THEN 0
                WHEN name_en LIKE ? ESCAPE '!' OR name_ar LIKE ? ESCAPE '!' THEN 1 ELSE 2 END",
                [$term, $term, $prefix, $prefix])
            ->orderBy('name_en')->orderBy('strength_text')->orderBy('pack_size')->orderBy('id')
            ->paginate($perPage, $columns, 'matches_page', $page);

        return [
            'data' => $packs->getCollection()->map(fn (Medicine $medicine) => $medicine->only([
                'id', 'name_ar', 'name_en', 'dosage_form', 'strength_text', 'pack_size', 'pack_unit',
            ]) + [
                'ingredients' => $medicine->ingredients->pluck('activeIngredient')->filter()->map->only(['name_ar', 'name_en'])->values(),
                'photo_url' => $medicine->publicPackagePhotoUrl(),
            ]),
            'total' => $packs->total(),
            'current_page' => $packs->currentPage(),
            'last_page' => $packs->lastPage(),
        ];
    }
}
