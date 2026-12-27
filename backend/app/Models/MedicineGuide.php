<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MedicineGuide extends Model
{
    protected $primaryKey = 'medicine_id';

    public $incrementing = false;

    protected $fillable = ['medicine_id', 'package_key', 'content'];

    protected function casts(): array
    {
        return ['content' => 'array'];
    }

    // A catalogue edit must never silently move guidance to a different formulation.
    public static function packageKey(Medicine $medicine): string
    {
        return hash('sha256', json_encode([
            $medicine->only(['name_en', 'generic_name_en', 'strength_text', 'dosage_form', 'route',
                'manufacturer_name', 'pack_size', 'pack_unit']),
            $medicine->ingredients->sortBy('active_ingredient_id')->map(fn ($row) => $row->only([
                'active_ingredient_id', 'strength_value', 'strength_unit', 'per_value', 'per_unit',
            ]))->values(),
        ], JSON_THROW_ON_ERROR));
    }

    public function forPackage(Medicine $medicine): ?array
    {
        return $this->package_key === self::packageKey($medicine) ? $this->content : null;
    }
}
