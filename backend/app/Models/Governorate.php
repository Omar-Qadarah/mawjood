<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Governorate extends Model
{
    protected $primaryKey = 'code';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['code', 'name_ar', 'name_en', 'latitude', 'longitude', 'home_order', 'tour_order', 'map_bounds', 'photo_type'];

    protected $hidden = ['photo_path', 'photo_data', 'photo_type'];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'home_order' => 'integer',
            'photo_pharmacy_id' => 'integer',
            'tour_order' => 'integer',
            'map_bounds' => 'array',
            'photo_credit' => 'array',
            'has_photo' => 'boolean',
        ];
    }

    public function photoPharmacy(): BelongsTo
    {
        return $this->belongsTo(Pharmacy::class, 'photo_pharmacy_id');
    }
}

