<?php

namespace App\Models;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Membership extends Model
{
    protected $fillable = [
        'user_id',
        'pharmacy_id',
    ];

    protected function casts(): array
    {
        return [
            'role' => MembershipRole::class,
            'is_active' => 'boolean',
        ];
    }

    public function scopeActiveOwners(Builder $query): Builder
    {
        return $query->join('users', 'users.id', '=', 'memberships.user_id')
            ->where('memberships.role', MembershipRole::Owner->value)->where('memberships.is_active', true)
            ->where('users.platform_role', PlatformRole::Customer->value)->where('users.is_active', true)
            ->whereNull('users.anonymized_at');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function pharmacy(): BelongsTo
    {
        return $this->belongsTo(Pharmacy::class);
    }
}
