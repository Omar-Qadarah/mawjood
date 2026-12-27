<?php

namespace App\Models;

use App\Support\DemoMedicinePhotos;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Medicine extends Model
{
    protected $fillable = [
        'generic_name_en',
        'generic_name_ar',
        'name_en',
        'name_ar',
        'dosage_form',
        'route',
        'strength_text',
        'brand_name',
        'manufacturer_name',
        'pack_size',
        'pack_unit',
        'barcode',
        'jfda_registration_no',
        'registration_status',
        'registration_expiry',
        'official_price',
        'currency',
        'official_price_effective_date',
        'dispensing_class',
        'search_normalized',
        'catalog_status',
    ];

    protected $hidden = ['demo_photos', 'package_photo_path', 'package_photo_removed'];

    protected function casts(): array
    {
        return [
            'demo_photos' => 'array',
            'package_photo_removed' => 'boolean',
            'pack_size' => 'decimal:3',
            'official_price' => 'decimal:3',
            'official_price_effective_date' => 'date',
            'registration_expiry' => 'date',
        ];
    }

    public const PUBLIC_CATALOG_STATUSES = ['listed', 'active'];

    public function publicPackagePhotoUrl(): ?string
    {
        if (! in_array($this->catalog_status, self::PUBLIC_CATALOG_STATUSES, true) || $this->package_photo_removed) {
            return null;
        }

        return $this->package_photo_path
            ? route('api.v1.medicines.catalog.photo', ['medicine' => $this->id, 'v' => substr(hash('sha256', $this->package_photo_path), 0, 12)], absolute: false)
            : DemoMedicinePhotos::packageUrl($this);
    }

    public function scopePublicCatalog(Builder $query): Builder
    {
        return $query->whereIn('catalog_status', self::PUBLIC_CATALOG_STATUSES);
    }

    public function scopeMatchingCatalogSearch(Builder $query, string $search): Builder
    {
        $pattern = '%'.strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        return $query->where(function (Builder $query) use ($pattern): void {
            $query->whereRaw("search_normalized LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("generic_name_en LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("generic_name_ar LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("barcode LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("jfda_registration_no LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereHas('ingredients.activeIngredient', function (Builder $ingredient) use ($pattern): void {
                    $ingredient->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]);
                });
        });
    }

    public function scopeMatchingPrescriptionName(Builder $query, string $name): Builder
    {
        return $query->where(fn (Builder $medicine) => $medicine->where('name_en', $name)
            ->orWhere('name_ar', $name)->orWhere('generic_name_en', $name)
            ->orWhere('generic_name_ar', $name)->orWhere('brand_name', $name));
    }

    public function scopeMatchingPrescriptionStrength(Builder $query, string $strength): Builder
    {
        return $query->whereRaw(
            "REPLACE(REPLACE(REGEXP_REPLACE(LOWER(TRIM(strength_text)), ' per (tablet|capsule)$', ''), ' per ', '/'), ' ', '') = ?",
            [self::normalizePrescriptionStrength($strength)],
        );
    }

    public static function normalizePrescriptionStrength(string $strength): string
    {
        $strength = strtr(mb_strtolower($strength), [
            '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
            '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
            '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
            '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
            '٫' => '.', '٪' => '%',
            'ميكروغرام' => 'mcg', 'مليلتر' => 'ml', 'ملليتر' => 'ml', 'مل' => 'ml',
            'ملليغرام' => 'mg', 'مليغرام' => 'mg', 'ملغ' => 'mg', 'ملجم' => 'mg',
            'مغ' => 'mg', 'مجم' => 'mg',
            'غرام' => 'g', 'لكل' => ' per ',
        ]);
        $strength = preg_replace('/\s+per\s+(tablet|capsule)$/u', '', $strength);
        return preg_replace(['/\s+per\s+/u', '/\s+/u'], ['/', ''], $strength);
    }

    public function catalogRevision(): string
    {
        $components = $this->ingredients->sortBy('id')->map(fn (MedicineIngredient $row) => $row->only([
            'active_ingredient_id', 'strength_value', 'strength_unit', 'per_value', 'per_unit',
        ]))->values();

        return hash('sha256', json_encode([
            $this->only([...$this->getFillable(), 'package_photo_path', 'package_photo_removed']),
            $components,
        ], JSON_THROW_ON_ERROR));
    }

    public function guide(): HasOne
    {
        return $this->hasOne(MedicineGuide::class);
    }

    public function ingredients(): HasMany
    {
        return $this->hasMany(MedicineIngredient::class);
    }

    public function inventoryItems(): HasMany
    {
        return $this->hasMany(InventoryItem::class);
    }
}
