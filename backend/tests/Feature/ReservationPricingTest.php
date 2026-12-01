<?php

namespace Tests\Feature;

use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\InventoryItem;
use App\Models\Reservation;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReservationPricingTest extends TestCase
{
    use RefreshDatabase;

    public function test_quote_price_is_checked_and_completed_pickup_has_the_original_fee(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $item = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole();
        $item->update(['selling_price' => '1.010']);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($item->pharmacy_id, ['role' => 'owner', 'is_active' => true]);

        $cart = [
            'pharmacy_id' => $item->pharmacy_id,
            'items' => [['inventory_item_id' => $item->id, 'quantity' => 1]],
        ];
        $this->actingAs($customer, 'web')->postJson('/api/v1/reservations/quote', $cart)->assertOk()
            ->assertExactJson(['data' => ['subtotal' => '1.010', 'service_fee' => '0.051', 'total' => '1.061', 'currency' => 'JOD']]);
        $this->assertDatabaseCount('reservations', 0);
        $this->assertSame(0, (int) $item->batches()->sum('quantity_held'));

        $checkout = $cart + ['idempotency_key' => 'pricing-test', 'expected_total' => '1.061', 'expected_currency' => 'JOD'];
        $item->update(['selling_price' => '2.000']);
        $this->postJson('/api/v1/reservations', $checkout)->assertConflict();
        $this->assertDatabaseCount('reservations', 0);
        $this->assertSame(0, (int) $item->batches()->sum('quantity_held'));

        $item->update(['selling_price' => '1.010']);
        $id = $this->postJson('/api/v1/reservations', $checkout)->assertCreated()
            ->assertJsonPath('data.pricing.service_fee', '0.051')->assertJsonPath('data.receipt', null)->json('data.id');
        $this->getJson('/api/v1/reservations/'.$id)->assertOk()->assertJsonPath('data.receipt', null);
        $item->update(['selling_price' => '3.000']);
        $this->postJson('/api/v1/reservations', $checkout)->assertOk()->assertJsonPath('data.pricing.total', '1.061');

        $reservation = Reservation::findOrFail($id);
        app(ReviewReservationAction::class)->execute($reservation, $owner, ReservationStatus::Confirmed, null);
        $code = $this->postJson('/api/v1/reservations/'.$id.'/pickup-code')->assertCreated()->json('data.pickup_code');

        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->postJson('/api/v1/pharmacy-operations/reservations/'.$id.'/complete', ['pickup_code' => $code])
            ->assertOk()->assertJsonPath('data.receipt.total', '1.061')->assertJsonPath('data.receipt.service_fee', '0.051');

        $other = User::factory()->create();
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->getJson('/api/v1/reservations/'.$id)->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson('/api/v1/reservations/'.$id)->assertOk()
            ->assertJsonPath('data.receipt.subtotal', '1.010')
            ->assertJsonPath('data.receipt.service_fee', '0.051')
            ->assertJsonPath('data.receipt.total', '1.061');
    }
}

