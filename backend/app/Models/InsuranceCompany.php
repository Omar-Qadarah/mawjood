<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class InsuranceCompany extends Model
{
    protected $fillable = ['name', 'name_ar', 'name_en', 'is_active'];

    public function displayName(string $language): string
    {
        return ($language === 'ar' ? $this->name_ar : $this->name_en) ?: $this->name;
    }

    public static function hasName(string $name): bool
    {
        return self::query()->where('name', $name)
            ->orWhere('name_ar', $name)->orWhere('name_en', $name)->exists();
    }

    public function pharmacies(): BelongsToMany
    {
        return $this->belongsToMany(Pharmacy::class);
    }

    protected function casts(): array
    {
        return ['is_active' => 'boolean'];
    }
}
