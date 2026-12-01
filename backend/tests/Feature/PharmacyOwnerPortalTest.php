<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PharmacyOwnerPortalTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/pharmacy-operations';

    public function test_owner_lists_active_memberships_and_reads_only_own_reservations(): void
    {
        $owner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $owned = $this->pharmacy('Owned');
        $staff = $this->pharmacy('Staff');
        $inactive = $this->pharmacy('Inactive');
        $otherOwner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $owner->pharmacies()->attach($owned->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        $owner->pharmacies()->attach($staff->id, ['role' => MembershipRole::Staff->value, 'is_active' => true]);
        $owner->pharmacies()->attach($inactive->id, ['role' => MembershipRole::Owner->value, 'is_active' => false]);
        $other = $this->pharmacy('Other');
        $otherOwner->pharmacies()->attach($other->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);

        $mine = $this->reservation($owner, $owned, 'MINE');
        $theirs = $this->reservation($otherOwner, $other, 'THEIRS');

        $this->actingAs($owner, 'web')->getJson(self::API.'/pharmacies')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $owned->id);
        $this->getJson(self::API.'/reservations?pharmacy_id='.$owned->id)->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.code', $mine->code);
        $this->getJson(self::API.'/reservations/'.$mine->id)->assertOk()
            ->assertJsonPath('data.code', $mine->code);
        $this->getJson(self::API.'/reservations?pharmacy_id='.$other->id)->assertForbidden();
        $this->getJson(self::API.'/reservations/'.$theirs->id)->assertForbidden();
    }

    public function test_owned_pharmacies_require_an_active_owner_account(): void
    {
        $path = self::API.'/pharmacies';
        $this->getJson($path)->assertUnauthorized();
        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $admin = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Admin]);
        $inactiveOwner = User::factory()->create(['is_active' => false, 'platform_role' => PlatformRole::Customer]);
        $inactiveOwner->pharmacies()->attach($this->pharmacy('Inactive owner')->id, [
            'role' => MembershipRole::Owner->value, 'is_active' => true,
        ]);

        foreach ([$customer, $admin, $inactiveOwner] as $user) {
            $this->actingAs($user, 'web')->getJson($path)->assertForbidden();
        }
    }

    private function pharmacy(string $name): Pharmacy
    {
        return Pharmacy::create([
            'name_en' => $name, 'name_ar' => $name, 'license_no' => 'OWNER-'.$name,
            'address' => 'Amman', 'city' => 'Amman', 'governorate' => 'Amman',
            'latitude' => 31.95, 'longitude' => 35.91,
        ]);
    }

    private function reservation(User $user, Pharmacy $pharmacy, string $code): Reservation
    {
        return Reservation::create([
            'code' => $code, 'user_id' => $user->id, 'pharmacy_id' => $pharmacy->id, 'idempotency_key' => $code, 'status' => 'pending',
        ]);
    }
}
