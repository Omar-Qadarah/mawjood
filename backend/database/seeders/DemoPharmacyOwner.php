<?php

namespace Database\Seeders;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Support\Str;
use RuntimeException;

final class DemoPharmacyOwner
{
    public static function ensure(Pharmacy $pharmacy): void
    {
        if ($pharmacy->memberships()->activeOwners()->exists()) {
            return;
        }

        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Assign an active owner before importing pharmacy '.$pharmacy->license_no.'.');
        }

        $owner = User::forceCreate([
            'name' => 'Demo Pharmacy Owner '.$pharmacy->id,
            'email' => 'demo.pharmacy.owner.'.$pharmacy->id.'@mawjood.example.test',
            'password' => Str::random(40),
            'locale' => 'en',
            'platform_role' => PlatformRole::Customer,
            'is_active' => true,
        ]);
        $owner->pharmacies()->attach($pharmacy->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
    }
}
