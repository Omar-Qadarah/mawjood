<?php

namespace Tests\Feature;

use App\Actions\Reservation\CreateReservationAction;
use App\Enums\PlatformRole;
use App\Models\InventoryItem;
use App\Models\Reservation;
use App\Models\ReservationNotification;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerReservationNotificationTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/customer/notifications';

    public function test_approval_feed_and_notification_changes_are_private_and_persistent(): void
    {
        $this->getJson(self::ENDPOINT)->assertUnauthorized();
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $stock = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole();
        [$owner, $customer, $other] = User::factory()->count(3)->create([
            'platform_role' => PlatformRole::Customer, 'is_active' => true,
        ])->all();
        $owner->pharmacies()->attach($stock->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $reservation = $this->reserve($customer, $stock, 'customer-notice');
        $otherReservation = $this->reserve($other, $stock, 'other-notice');
        $otherNotice = ReservationNotification::where('reservation_id', $otherReservation->id)->sole();

        $this->travel(1)->seconds();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->patchJson('/api/v1/pharmacy-operations/reservations/'.$reservation->id, [
            'status' => 'confirmed',
        ])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web');
        $feed = $this->getJson(self::ENDPOINT)->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.event', 'confirmed')->assertJsonPath('data.0.reservation_id', $reservation->id)
            ->assertJsonPath('data.1.event', 'pending')->assertJsonPath('unread_count', 2);
        $confirmed = self::ENDPOINT.'/'.$feed->json('data.0.id');
        $submitted = self::ENDPOINT.'/'.$feed->json('data.1.id');

        $this->patchJson(self::ENDPOINT.'/'.$otherNotice->id, ['action' => 'dismiss'])->assertNotFound();
        $this->patchJson($confirmed, ['action' => 'read'])->assertOk()->assertJsonPath('unread_count', 1);
        $this->patchJson($confirmed, ['action' => 'read'])->assertOk()->assertJsonPath('unread_count', 1);
        $this->getJson(self::ENDPOINT)->assertJsonPath('data.0.read', true)
            ->assertJsonPath('data.0.occurred_at', $feed->json('data.0.occurred_at'));
        $this->getJson(self::ENDPOINT.'?unread=1')->assertJsonCount(1, 'data')->assertJsonPath('data.0.event', 'pending');
        $this->patchJson($submitted, ['action' => 'dismiss'])->assertOk()->assertJsonPath('unread_count', 0);
        $this->getJson(self::ENDPOINT)->assertJsonCount(1, 'data');
        $this->patchJson(self::ENDPOINT, ['action' => 'dismiss'])->assertOk()->assertJsonPath('has_notifications', false);
        $this->getJson(self::ENDPOINT)->assertJsonCount(0, 'data');
        $this->assertNull($otherNotice->fresh()->dismissed_at);
        $this->assertSame($feed->json('data.1.occurred_at'),
            ReservationNotification::findOrFail($feed->json('data.1.id'))->occurred_at->toISOString());
    }

    private function reserve(User $customer, InventoryItem $stock, string $key): Reservation
    {
        return app(CreateReservationAction::class)->execute($customer, [
            'pharmacy_id' => $stock->pharmacy_id,
            'idempotency_key' => $key,
            'items' => [['inventory_item_id' => $stock->id, 'quantity' => 1]],
        ]);
    }
}
