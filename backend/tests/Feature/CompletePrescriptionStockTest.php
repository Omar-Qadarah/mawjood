<?php

namespace Tests\Feature;

use App\Enums\InventoryBatchStatus;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CompletePrescriptionStockTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/prescriptions/pharmacies';

    public function test_search_requires_a_customer_and_valid_quantities(): void
    {
        $this->postJson(self::ENDPOINT)->assertUnauthorized();
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web')->postJson(self::ENDPOINT, [
            'items' => [['name' => 'Paracetamol', 'strength' => '500 mg', 'quantity' => 0]],
        ])->assertUnprocessable()->assertJsonValidationErrors('items.0.quantity');
    }

    public function test_only_complete_pharmacies_are_returned_with_all_eligible_packages(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $pharmacy = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')->sole();
        $partial = $pharmacy->replicate();
        $partial->license_no = 'DEMO-PARTIAL-STOCK';
        $partial->name_en = 'Partial Stock Pharmacy';
        $partial->save();
        $tablets = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $this->stock($partial, $tablets, 'PARTIAL', 100);

        $alternative = $tablets->replicate();
        $alternative->name_en = 'Demo Paracetamol 30 Tablets';
        $alternative->pack_size = 30;
        $alternative->save();
        $this->stock($pharmacy, $alternative, 'ALT-PACK', 8);

        $inactive = $pharmacy->replicate();
        $inactive->license_no = 'DEMO-UNAPPROVED-STOCK';
        $inactive->status = PharmacyStatus::Pending;
        $inactive->save();
        $this->stock($inactive, $tablets, 'HIDDEN-TABLETS', 100);
        $this->stock($inactive, Medicine::where('name_en', 'Demo Paracetamol Suspension')->sole(), 'HIDDEN-SUSPENSION', 100);

        $items = [
            ['name' => 'Paracetamol', 'strength' => '٥٠٠ ملغ', 'quantity' => 2],
            ['name' => 'Paracetamol', 'strength' => '١٢٠ ملغ/٥ مل', 'quantity' => 3],
        ];
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web')->postJson(self::ENDPOINT, ['items' => $items])
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('meta.match_type', 'complete')->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.pharmacy.id', $pharmacy->id)
            ->assertJsonPath('data.0.items.0.quantity', 2)->assertJsonCount(2, 'data.0.items.0.packages')
            ->assertJsonCount(1, 'data.0.items.1.packages');

        $grouped = ['items' => $items, 'group_by' => 'pharmacy', 'include_map' => true, 'per_page' => 6];
        $this->postJson(self::ENDPOINT, $grouped)
            ->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.partial', false)
            ->assertJsonPath('data.0.prescription_items.0.quantity', 2)->assertJsonCount(2, 'data.0.prescription_items.0.packages');
        $this->postJson(self::ENDPOINT, $grouped + ['sort' => 'price'])
            ->assertUnprocessable()->assertJsonValidationErrors('sort');
        $this->postJson(self::ENDPOINT, $grouped + ['exclude_pharmacy_ids' => [$pharmacy->id], 'sort' => 'rating'])
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $partial->id)
            ->assertJsonPath('data.0.partial', true)->assertJsonCount(1, 'map_points')->assertJsonPath('map_points.0.id', $partial->id);
        $this->postJson(self::ENDPOINT, $grouped + ['in_stock' => true, 'exclude_pharmacy_ids' => [$pharmacy->id]])
            ->assertOk()->assertJsonCount(0, 'data')->assertJsonCount(0, 'map_points');

        $this->postJson(self::ENDPOINT, [
            'items' => $items, 'exclude_pharmacy_ids' => [$pharmacy->id],
        ])->assertOk()->assertJsonPath('meta.match_type', 'partial')->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.pharmacy.id', $partial->id);
        $this->postJson(self::ENDPOINT, [
            'items' => $items, 'exclude_pharmacy_ids' => [$pharmacy->id, $partial->id],
        ])->assertOk()->assertJsonPath('meta.match_type', 'none')->assertJsonCount(0, 'data');

        $items[1]['quantity'] = 17;
        $this->postJson(self::ENDPOINT, ['items' => $items])->assertOk()
            ->assertJsonPath('meta.match_type', 'partial')->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.pharmacy.id', $pharmacy->id)
            ->assertJsonPath('data.0.items.1.available_quantity', 16)
            ->assertJsonPath('data.0.items.1.selected_listing_id', $pharmacy->inventoryItems()
                ->whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Suspension'))->sole()->id)
            ->assertJsonPath('data.1.pharmacy.id', $partial->id)
            ->assertJsonPath('data.1.items.1.selected_listing_id', null)
            ->assertJsonPath('data.1.items.1.available_quantity', 0);

        $this->postJson(self::ENDPOINT, ['items' => [[
            'name' => 'No matching medicine', 'strength' => '500 mg', 'quantity' => 1,
        ]]])->assertOk()->assertJsonPath('meta.match_type', 'none')->assertJsonCount(0, 'data');
    }

    public function test_search_without_strength_returns_available_strengths_without_selecting_a_package(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web');

        $this->postJson(self::ENDPOINT, ['items' => [
            ['name' => 'Paracetamol', 'quantity' => 1],
            ['name' => 'Paracetamol', 'strength' => null, 'quantity' => 1],
        ]])->assertOk()->assertJsonPath('meta.match_type', 'complete')
            ->assertJsonCount(1, 'data.0.items')->assertJsonPath('data.0.items.0.quantity', 2)
            ->assertJsonPath('data.0.items.0.selected_listing_id', null)
            ->assertJsonCount(2, 'data.0.items.0.packages');
    }

    public function test_wrong_strength_returns_other_packages_with_no_default_selection(): void
    {
        Http::preventStrayRequests();
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web');

        $this->postJson(self::ENDPOINT, ['items' => [
            ['name' => 'Paracetamol', 'strength' => '999 mg', 'quantity' => 1],
        ]])->assertOk()->assertJsonPath('data.0.items.0.strength_mismatch', true)
            ->assertJsonPath('data.0.items.0.selected_listing_id', null)
            ->assertJsonCount(2, 'data.0.items.0.packages');

        Http::assertNothingSent();
    }

    public function test_misspelled_name_uses_local_smart_search_and_requires_a_package_choice(): void
    {
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response([
            'done' => true, 'done_reason' => 'stop',
            'message' => ['content' => '{"term":"Paracetamol"}'],
        ])]);
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web');

        $this->postJson(self::ENDPOINT, ['items' => [
            ['name' => 'Paracetmol', 'strength' => '500 mg', 'quantity' => 1],
        ]])->assertOk()->assertJsonPath('data.0.items.0.name', 'Paracetmol')
            ->assertJsonPath('data.0.items.0.suggested_name', 'Paracetamol')
            ->assertJsonPath('data.0.items.0.strength_mismatch', false)
            ->assertJsonPath('data.0.items.0.selected_listing_id', null)
            ->assertJsonCount(1, 'data.0.items.0.packages');

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request) => $request['messages'][1]['content'] === 'Paracetmol');
    }

    public function test_search_does_not_count_the_same_listing_for_multiple_confirmed_lines(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $items = [
            ['name' => 'Demo Paracetamol Tablets', 'strength' => '500 mg', 'quantity' => 1],
            ['name' => 'Paracetamol', 'strength' => '500 mg', 'quantity' => 1],
        ];
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web')->postJson(self::ENDPOINT, ['items' => $items])
            ->assertOk()->assertJsonPath('meta.match_type', 'partial')->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.matched_lines', 1)
            ->assertJsonPath('data.0.items.1.selected_listing_id', null);

        $items[0] = ['name' => 'Paracetamol', 'strength' => '٥٠٠ ملغ', 'quantity' => 2];
        $this->postJson(self::ENDPOINT, ['items' => $items])->assertOk()
            ->assertJsonCount(1, 'data.0.items')->assertJsonPath('data.0.items.0.quantity', 3);
    }

    public function test_pharmacies_are_sorted_by_display_name_before_pagination(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $source = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')->sole();
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        foreach ([2, 4, 1, 3] as $number) {
            $pharmacy = $source->replicate();
            $pharmacy->license_no = "RX-SORT-$number";
            $pharmacy->name_en = "Store $number";
            $pharmacy->name_ar = 'صيدلية '.(5 - $number);
            $pharmacy->save();
            $this->stock($pharmacy, $medicine, "SORT-$number", 10);
        }

        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web');
        $query = [
            'items' => [['name' => 'Paracetamol', 'strength' => '500 mg', 'quantity' => 1]],
            'exclude_pharmacy_ids' => [$source->id], 'per_page' => 3, 'page' => 2,
        ];
        $this->postJson(self::ENDPOINT, $query + ['sort' => 'name_desc'])->assertOk()
            ->assertJsonPath('meta.total', 4)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.per_page', 3)->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.pharmacy.name_en', 'Store 1');
        $this->postJson(self::ENDPOINT, $query + ['sort' => 'name_asc', 'language' => 'ar'])->assertOk()
            ->assertJsonPath('data.0.pharmacy.name_ar', 'صيدلية 4');
        $this->postJson(self::ENDPOINT, ['per_page' => 999, 'sort' => 'invalid'] + $query)
            ->assertUnprocessable()->assertJsonValidationErrors(['per_page', 'sort']);
    }

    private function stock(Pharmacy $pharmacy, Medicine $medicine, string $batch, int $quantity): void
    {
        $listing = $pharmacy->inventoryItems()->create([
            'medicine_id' => $medicine->id,
            'selling_price' => '2.500',
            'is_listed' => true,
        ]);
        $listing->batches()->create([
            'batch_no' => $batch,
            'expiry_date' => today('Asia/Amman')->addMonth(),
            'quantity_on_hand' => $quantity,
            'status' => InventoryBatchStatus::Active,
        ]);
    }
}
