<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class InsuranceCompany extends Model
{
    protected $fillable = ['name', 'name_ar', 'name_en', 'is_active'];

    public function pharmacies(): BelongsToMany
    {
        return $this->belongsToMany(Pharmacy::class);
    }

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }
}
