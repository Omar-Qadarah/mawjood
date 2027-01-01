<?php

namespace Tests\Feature;

use App\Enums\InventoryBatchStatus;
use App\Enums\PharmacyStatus;
use App\Models\Medicine;
use App\Models\Pharmacy;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MedicineDirectoryFreshnessTest extends TestCase
{
    use RefreshDatabase;

    public function test_changes_without_model_events_are_visible_on_the_next_read(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $url = '/api/v1/medicines/catalog?per_page=48';
        $first = $this->getJson($url)->assertOk();
        $this->assertGreaterThanOrEqual(10, count($first->json('data')));
        $this->getJson($url)->assertExactJson($first->json());

        $pack = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $ingredient = $pack->ingredients()->firstOrFail()->activeIngredient;
        $ingredient->newQuery()->whereKey($ingredient)->update(['name_ar' => 'مادة تجريبية']);
        Medicine::whereKey($pack)->update([
            'name_en' => 'Renamed pack', 'strength_text' => 'Test strength',
            'package_photo_path' => 'medicine-package-photos/fixture.jpg', 'package_photo_removed' => false,
        ]);
        $changed = $this->getJson($url)->assertOk()
            ->assertJsonFragment(['name_ar' => 'مادة تجريبية'])
            ->assertJsonFragment(['name_en' => 'Renamed pack'])
            ->assertJsonFragment(['strength_text' => 'Test strength']);
        $photo = collect($changed->json('data'))->flatMap->packs->firstWhere('id', $pack->id)['photo_url'];
        $this->assertNotEmpty($photo);
        Medicine::whereKey($pack)->update(['package_photo_removed' => true]);
        $this->getJson($url)->assertJsonMissing(['photo_url' => $photo]);
        Medicine::whereKey($pack)->update(['catalog_status' => 'hidden']);
        $this->getJson($url)->assertJsonMissing(['id' => $pack->id]);
    }

    public function test_in_stock_pages_follow_holds_expiry_and_listing_changes(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $site = new Pharmacy(['name_en' => 'Stock test', 'name_ar' => 'صيدلية تجريبية', 'license_no' => 'CARD-TEST',
            'governorate' => 'Amman', 'city' => 'Amman', 'address' => 'Test address', 'latitude' => 31.95, 'longitude' => 35.91]);
        $site->status = PharmacyStatus::Active;
        $site->save();
        $today = today('Asia/Amman');
        foreach (Medicine::query()->publicCatalog()->get() as $medicine) {
            $item = $site->inventoryItems()->create(['medicine_id' => $medicine->id, 'selling_price' => 2, 'is_listed' => true]);
            $batch = $item->batches()->create(['batch_no' => 'TEST-'.$medicine->id, 'quantity_on_hand' => 1,
                'status' => InventoryBatchStatus::Active, 'expiry_date' => $today]);
        }

        $url = '/api/v1/medicines/catalog?per_page=48&in_stock=1';
        $initial = $this->getJson($url)->assertOk()->assertJsonFragment(['id' => $medicine->id]);
        $this->assertGreaterThan(10, count($initial->json('data')));
        $batch->forceFill(['quantity_held' => 1])->save();
        $this->getJson($url)->assertJsonMissing(['id' => $medicine->id]);
        $batch->forceFill(['quantity_held' => 0])->save();
        $this->getJson($url)->assertExactJson($initial->json());
        $batch->forceFill(['expiry_date' => $today->copy()->subDay()])->save();
        $this->getJson($url)->assertJsonMissing(['id' => $medicine->id]);
        $batch->forceFill(['expiry_date' => $today])->save();
        $item->forceFill(['is_listed' => false])->save();
        $this->getJson($url)->assertJsonMissing(['id' => $medicine->id]);
    }
}

