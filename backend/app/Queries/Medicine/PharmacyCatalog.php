<?php

namespace App\Queries\Medicine;

use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\DemoMedicinePhotos;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;

final class PharmacyCatalog
{
    /** @param  Builder<Pharmacy>  $query */
    public function pharmacyCatalogPage(Builder $query, Closure $catalog, bool $filterByPharmacy, int|string $perPage): LengthAwarePaginator
    {
        $pharmacyIds = (clone $query)->select('pharmacies.id')->reorder();
        $columns = ['id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit',
            'catalog_status', 'package_photo_path', 'package_photo_removed'];
        if (DemoMedicinePhotos::enabled()) {
            $columns[] = 'demo_photos';
        }

        $page = Medicine::query()->publicCatalog()
            ->when($filterByPharmacy, fn ($medicines) => $medicines->whereHas('inventoryItems',
                fn ($items) => $catalog($items)->whereIn('pharmacy_id', $pharmacyIds)))
            ->orderBy('name_en')->orderBy('id')->paginate($perPage, $columns);
        return $page->through(fn (Medicine $medicine) => $medicine->only([
            'id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit',
        ]) + ['photo_url' => $medicine->publicPackagePhotoUrl()]);
    }
}
