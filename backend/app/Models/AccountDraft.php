<?php

namespace App\Models;

use App\Enums\MembershipRole;
use Illuminate\Database\Eloquent\Model;

class AccountDraft extends Model
{
    protected $casts = ['content' => 'encrypted:array'];
    protected $dateFormat = 'Y-m-d H:i:s.u';
    protected $visible = ['slot', 'version', 'content'];

    public static function forPage(User $user, string $role): array
    {
        $query = self::where('user_id', $user->id);
        if ($role === 'owner') {
            $owned = $user->memberships()->where('is_active', true)
                ->where('role', MembershipRole::Owner->value)->select('pharmacy_id');
            $query->where('slot', 'like', 'stock.%')
                ->where(fn ($q) => $q->whereNull('pharmacy_id')->orWhereIn('pharmacy_id', $owned));
        } else {
            $query->where('slot', 'like', 'booking.%');
        }

        return $query->orderBy('updated_at')->get(['slot', 'version', 'content'])->toArray();
    }
}
