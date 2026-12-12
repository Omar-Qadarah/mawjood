<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\Pharmacy;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OwnerStockMovementIndexTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_reads_actual_balances_and_cannot_query_another_pharmacy(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $pharmacy = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')->sole();
        $owner->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);
        $other = Pharmacy::create([
            'name_ar' => 'Other pharmacy', 'name_en' => 'Other pharmacy', 'license_no' => 'MOVEMENT-OTHER',
            'address' => 'Test address', 'city' => 'Amman', 'governorate' => 'Amman',
            'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $item = $pharmacy->inventoryItems()->firstOrFail();
        $base = '/api/v1/pharmacy-operations';
        $history = $base.'/stock-movements';
        $stock = $base.'/inventory-items/'.$item->id;

        $this->getJson($history.'?pharmacy_id='.$pharmacy->id)->assertUnauthorized();
        $this->actingAs($owner, 'web');
        $this->getJson($history.'?pharmacy_id='.$other->id)->assertForbidden();

        $receipt = $this->postJson($stock.'/receipts', [
            'batch_no' => 'HISTORY-TEST', 'expiry_date' => today('Asia/Amman')->addMonth()->toDateString(),
            'quantity' => 8, 'purchase_unit_cost' => '1.200',
        ])->assertCreated();
        $batch = $receipt->json('data.batch_id');

        $this->postJson($stock.'/batches/'.$batch.'/adjustments', [
            'quantity' => -3, 'reason' => 'Test stock count correction',
        ])->assertCreated();
        $this->getJson($history.'?pharmacy_id='.$pharmacy->id.'&inventory_item_id='.$item->id)
            ->assertOk()
            ->assertJsonPath('data.0.type', 'adjustment')
            ->assertJsonPath('data.0.quantity_before', 8)
            ->assertJsonPath('data.0.quantity_after', 5)
            ->assertJsonPath('data.1.type', 'receipt')
            ->assertJsonPath('data.1.quantity_before', 0)
            ->assertJsonPath('data.1.quantity_after', 8);
    }
}
