<?php

namespace App\Models;

use App\Enums\PlatformRole;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $fillable = [
        'name',
        'email',
        'phone',
        'password',
        'locale',
    ];

    protected $hidden = [
        'google_id',
        'password',
        'remember_token',
        'avatar_path',
        'avatar_original_path',
        'avatar_crop_settings',
    ];

    public function savedAddress(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(CustomerAddress::class);
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'anonymized_at' => 'datetime',
            'password' => 'hashed',
            'platform_role' => PlatformRole::class,
            'is_active' => 'boolean',
            'avatar_crop_settings' => 'array',
        ];
    }

    public function avatarSourcePath(): ?string
    {
        return $this->avatar_original_path ?? $this->avatar_path;
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(Membership::class);
    }

    public function pharmacies(): BelongsToMany
    {
        return $this->belongsToMany(Pharmacy::class, 'memberships')
            ->withPivot(['id', 'role', 'is_active'])
            ->withTimestamps();
    }
}
