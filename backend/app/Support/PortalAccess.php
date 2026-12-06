<?php

namespace App\Support;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\User;

final class PortalAccess
{
    public static function role(User $user): ?string
    {
        if (! $user->is_active || $user->anonymized_at !== null) {
            return null;
        }

        if ($user->platform_role === PlatformRole::Admin) {
            return 'admin';
        }

        return $user->memberships()->where('role', MembershipRole::Owner->value)->where('is_active', true)->exists()
            ? 'owner'
            : 'customer';
    }

    public static function destination(User $user, ?string $intended): string
    {
        $paths = match (self::role($user)) {
            'admin' => ['/admin'],
            'owner' => ['/owner'],
            'customer' => ['/my-reservations', '/my-profile', '/read-prescription', '/reserve'],
            default => ['/login'],
        };

        $target = parse_url($intended ?? '');
        if (in_array($target['path'] ?? null, $paths, true)) {
            return $target['path'].(isset($target['query']) ? '?'.$target['query'] : '');
        }

        return $paths[0];
    }
}
