<?php

namespace Tests\Feature;

use App\Actions\Reservation\CreateReservationAction;
use App\Enums\PlatformRole;
use App\Models\InventoryItem;
use App\Models\ReservationNotification;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LiveUpdateTest extends TestCase
{
    use RefreshDatabase;

    private const PATH = '/api/v1/live-updates';

    public function test_versions_are_private_and_track_changes_within_the_same_second(): void
    {
        $this->getJson(self::PATH)->assertUnauthorized();
        $this->freezeTime();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $item = InventoryItem::whereHas('medicine', fn ($q) => $q->where('name_en', 'Demo Paracetamol Tablets'))->sole();
        [$owner, $customer, $other] = User::factory()->count(3)->create([
            'platform_role' => PlatformRole::Customer, 'is_active' => true,
        ])->all();
        $owner->pharmacies()->attach($item->pharmacy_id, ['role' => 'owner', 'is_active' => true]);

        $private = $this->versions($other);
        $initial = $this->versions($customer);
        $stock = $this->versions($owner);
        $overview = $this->versions($admin);
        $this->assertEqualsCanonicalizing(['reservations', 'notifications'], array_keys($private));

        $booking = app(CreateReservationAction::class)->execute($customer, [
            'pharmacy_id' => $item->pharmacy_id, 'idempotency_key' => 'live-reservation',
            'items' => [['inventory_item_id' => $item->id, 'quantity' => 1]],
        ]);

        $pending = $this->versions($customer);
        $this->assertNotSame($initial['reservations'], $pending['reservations']);
        $this->assertNotSame($initial['notifications'], $pending['notifications']);
        $this->assertNotSame($stock['inventory'], $this->versions($owner)['inventory']);
        $this->assertNotSame($overview['dashboard'], $this->versions($admin)['dashboard']);
        $this->assertSame($private, $this->versions($other));

        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->patchJson('/api/v1/pharmacy-operations/reservations/'.$booking->id, [
            'status' => 'confirmed',
        ])->assertOk();
        $confirmed = $this->versions($customer);
        $this->assertNotSame($pending['reservations'], $confirmed['reservations']);
        ReservationNotification::where('reservation_id', $booking->id)->update(['read_at' => now()]);
        $read = $this->versions($customer);
        $this->assertNotSame($confirmed['notifications'], $read['notifications']);
        $this->assertSame($confirmed['reservations'], $read['reservations']);
        $this->assertSame($private, $this->versions($other));
    }

    private function versions(User $user): array
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($user, 'web')->getJson(self::PATH)->assertOk()
            ->assertJsonPath('account', $user->id)->json('versions');
    }
}
