<?php

namespace Tests\Feature;

use App\Enums\InventoryBatchStatus;
use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Enums\PharmacyStatus;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\User;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicMedicineSearchTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/medicines/search';

    public function test_guests_only_see_listed_packages_with_available_stock_at_active_pharmacies(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $listed = $this->listing($medicine, 'Public', PharmacyStatus::Active);
        $today = today('Asia/Amman');
        $this->batch($listed, InventoryBatchStatus::Active, $today->toDateString(), 10, 3);
        $this->batch($listed, InventoryBatchStatus::Active, $today->copy()->addDay()->toDateString(), 5, 1);
        $this->batch($listed, InventoryBatchStatus::Active, $today->copy()->subDay()->toDateString(), 50);
        foreach ([InventoryBatchStatus::Quarantined, InventoryBatchStatus::Damaged, InventoryBatchStatus::Recalled, InventoryBatchStatus::Inactive] as $status) {
            $this->batch($listed, $status, $today->toDateString(), 50);
        }

        $fullyHeld = $this->listing($medicine, 'Fully held', PharmacyStatus::Active);
        $this->batch($fullyHeld, InventoryBatchStatus::Active, $today->toDateString(), 6, 6);
        $this->batch($fullyHeld, InventoryBatchStatus::Quarantined, $today->toDateString(), 30);
        $expired = $this->listing($medicine, 'Expired', PharmacyStatus::Active);
        $this->batch($expired, InventoryBatchStatus::Active, $today->copy()->subDay()->toDateString(), 5);
        $this->listing($medicine, 'No batches', PharmacyStatus::Active);

        foreach ([
            $this->listing($medicine, 'Unlisted', PharmacyStatus::Active, false),
            $this->listing($medicine, 'Pending', PharmacyStatus::Pending),
            $this->listing($medicine, 'Suspended', PharmacyStatus::Suspended),
        ] as $excluded) {
            $this->batch($excluded, InventoryBatchStatus::Active, $today->toDateString(), 10);
        }

        $this->getJson(self::ENDPOINT.'?'.http_build_query(['search' => 'باراسيتامول']))->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $listed->id)
            ->assertJsonPath('data.0.pharmacy.id', $listed->pharmacy_id)
            ->assertJsonPath('data.0.medicine.id', $medicine->id)
            ->assertJsonPath('data.0.available_quantity', 11)
            ->assertJsonPath('data.0.selling_price', '2.250')
            ->assertJsonPath('data.0.currency', 'JOD')
            ->assertJsonMissingPath('data.0.batches')
            ->assertJsonMissingPath('data.0.quantity_held');
    }

    public function test_guest_search_matches_shared_ingredients_and_handles_empty_results_and_invalid_input(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Mawjood Demo Package')->sole();
        $listed = $this->listing($medicine, 'Combination', PharmacyStatus::Active);
        $this->batch($listed, InventoryBatchStatus::Active, today('Asia/Amman')->addDay()->toDateString(), 2);

        $this->getJson(self::ENDPOINT.'?search=Caffeine')->assertOk()
            ->assertJsonPath('data.0.medicine.id', $medicine->id)
            ->assertJsonPath('data.0.available_quantity', 2)
            ->assertJsonPath('meta.per_page', 10);
        $this->getJson(self::ENDPOINT.'?search=no-matching-package')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::ENDPOINT.'?search=%25')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson(self::ENDPOINT)->assertUnprocessable()->assertJsonValidationErrors('search');
        $this->getJson(self::ENDPOINT.'?search='.str_repeat('x', 151))->assertUnprocessable()
            ->assertJsonValidationErrors('search');
    }


    public function test_nearby_search_uses_the_signed_in_customers_saved_address(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $far = $this->listing($medicine, 'Far', PharmacyStatus::Active);
        $far->pharmacy->update(['latitude' => 32.01]);
        $far->update(['selling_price' => 1]);
        $near = $this->listing($medicine, 'Near', PharmacyStatus::Active);
        foreach ([$far, $near] as $item) {
            $this->batch($item, InventoryBatchStatus::Active, today('Asia/Amman')->addDay()->toDateString(), 5);
        }

        $url = self::ENDPOINT.'?search=Paracetamol';
        $addressUrl = '/api/v1/customer/address';
        $this->getJson($url)->assertOk()->assertJsonCount(2, 'data');
        $this->getJson($url.'&radius=2')->assertUnauthorized();
        $this->getJson($addressUrl)->assertUnauthorized();
        $this->deleteJson($addressUrl)->assertUnauthorized();

        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $this->actingAs($customer, 'web');
        $emptyRevision = $this->getJson($addressUrl)->assertOk()->assertJsonPath('data', null)->json('revision');
        $this->getJson($url.'&radius=2')->assertUnprocessable()->assertJsonValidationErrors('address');
        $fields = ['city' => 'Amman', 'street' => 'Demo Street', 'building' => '15', 'latitude' => 31.95, 'longitude' => 35.91];
        $this->patchJson($addressUrl, array_replace($fields, ['latitude' => 91]))
            ->assertUnprocessable()->assertJsonValidationErrors('latitude');
        $this->patchJson($addressUrl, array_replace($fields, ['latitude' => 0, 'longitude' => 0]))
            ->assertUnprocessable()->assertJsonValidationErrors(['latitude', 'longitude']);
        $this->assertDatabaseMissing('customer_addresses', ['user_id' => $customer->id]);
        $this->patchJson($addressUrl, $fields)->assertOk()->assertJsonPath('data.building', '15')->assertJsonMissingPath('data.user_id');
        $this->patchJson($addressUrl, ['revision' => $emptyRevision, 'street' => 'Stale'] + $fields)->assertConflict();
        $this->deleteJson($addressUrl, ['revision' => $emptyRevision])->assertConflict();
        $this->getJson($addressUrl)->assertOk()->assertJsonPath('data.street', 'Demo Street');
        $this->getJson($url.'&radius=2')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $near->id)->assertJsonPath('data.0.distance_km', 0)
            ->assertJsonMissingPath('data.0.latitude');
        $this->getJson($url.'&radius=20&sort=distance')->assertOk()->assertJsonPath('data.0.id', $near->id);
        $this->getJson($url.'&radius=20&sort=price')->assertUnprocessable()->assertJsonValidationErrors('sort');
        $this->getJson($url.'&group_by=pharmacy&sort=price')->assertUnprocessable()->assertJsonValidationErrors('sort');
        $this->getJson($url.'&radius=3')->assertUnprocessable()->assertJsonValidationErrors('radius');
        $other = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $other->savedAddress()->create($fields);
        $this->deleteJson($addressUrl, ['user_id' => $other->id])->assertOk()->assertJsonPath('data', null);
        $this->getJson($addressUrl)->assertOk()->assertJsonPath('data', null);
        $this->assertNotNull($other->savedAddress()->first());
        $this->getJson($url.'&group_by=pharmacy')->assertOk()->assertJsonPath('meta.has_address', false);
    }

    public function test_only_admins_manage_insurers_and_owners_can_assign_them_to_owned_pharmacies(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $included = $this->listing($medicine, 'Insured', PharmacyStatus::Active);
        $excluded = $this->listing($medicine, 'Uninsured', PharmacyStatus::Active);
        foreach ([$included, $excluded] as $item) {
            $this->batch($item, InventoryBatchStatus::Active, today('Asia/Amman')->addDay()->toDateString(), 5);
        }

        $directory = '/api/v1/admin/insurance-companies';
        $pharmacy = '/api/v1/pharmacy-operations/pharmacies/'.$included->pharmacy_id.'/insurance';
        $other = '/api/v1/pharmacy-operations/pharmacies/'.$excluded->pharmacy_id.'/insurance';
        $public = '/api/v1/insurance-companies';
        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $admin = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Admin]);
        $customer->memberships()->forceCreate(['pharmacy_id' => $included->pharmacy_id, 'role' => MembershipRole::Owner, 'is_active' => true]);

        $this->actingAs($customer, 'sanctum')->postJson($directory, ['name' => 'Demo Insurance'])->assertForbidden();
        $insurer = $this->actingAs($admin, 'sanctum')->postJson($directory, ['name_en' => 'Demo Insurance', 'name_ar' => 'التأمين التجريبي'])
            ->assertCreated()->assertJsonPath('data.is_active', true)->json('data.id');
        $this->getJson($directory.'?search=Demo')->assertOk()->assertJsonPath('data.0.id', $insurer);

        $this->actingAs($customer, 'sanctum')->patchJson($other, ['insurer_ids' => [$insurer]])->assertForbidden();
        $review = $this->patchJson($pharmacy, ['insurer_ids' => [$insurer]])->assertCreated()->json('data.id');
        $this->getJson($pharmacy)->assertExactJson(['data' => []]);
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/admin/review-requests/'.$review.'/approve')->assertOk();
        $this->actingAs($customer, 'sanctum');
        $this->getJson($pharmacy)->assertOk()->assertJsonPath('data.0', $insurer);

        $search = self::ENDPOINT.'?search=Paracetamol&insurer_id='.$insurer;
        $this->getJson($search)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $included->id)
            ->assertJsonPath('data.0.pharmacy.insurance_companies.0.name', 'Demo Insurance');

        $included->pharmacy->update(['latitude' => 32.01]);
        $customer->savedAddress()->create([
            'city' => 'Amman', 'street' => 'Demo Street', 'building' => '1', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $grouped = $search.'&group_by=pharmacy&include_map=1&radius=2';
        $this->getJson($grouped)->assertOk()->assertJsonPath('meta.scope', 'expanded')
            ->assertJsonCount(1, 'data')->assertJsonCount(1, 'map_points')
            ->assertJsonPath('data.0.insurance_companies.0.name_ar', 'التأمين التجريبي')
            ->assertJsonPath('data.0.insurance_companies.0.name', 'Demo Insurance')
            ->assertJsonPath('map_points.0.id', $included->pharmacy_id);
        $this->withoutVite()->actingAsGuest('web')->get('/pharmacies/'.$included->pharmacy_id)->assertOk()
            ->assertViewHas('profile.insurers.0', 'التأمين التجريبي');
        $this->get('/pharmacies/'.$included->pharmacy_id.'?lang=en')->assertOk()
            ->assertViewHas('profile.insurers.0', 'Demo Insurance');

        $noInsurance = self::ENDPOINT.'?group_by=pharmacy&include_map=1&no_insurance=1';
        $this->getJson($noInsurance.'&search=Paracetamol')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonCount(1, 'map_points')
            ->assertJsonPath('data.0.id', $excluded->pharmacy_id)
            ->assertJsonPath('map_points.0.id', $excluded->pharmacy_id);
        $this->getJson($noInsurance.'&in_stock=0')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $medicine->id);
        $this->getJson($noInsurance.'&insurer_id='.$insurer)->assertUnprocessable()->assertJsonValidationErrors('insurer_id');

        $this->actingAs($admin, 'sanctum')->patchJson($directory.'/'.$insurer, ['is_active' => false])->assertOk();
        $this->getJson($noInsurance.'&search=Paracetamol')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson($public)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($search)->assertUnprocessable()->assertJsonValidationErrors('insurer_id');
        $this->getJson($grouped)->assertUnprocessable()->assertJsonValidationErrors('insurer_id');
        $this->actingAsGuest('web')->get('/pharmacies/'.$included->pharmacy_id)->assertOk()->assertViewHas('profile.insurers', collect());
    }

    public function test_catalog_can_include_unstocked_packages_while_the_map_only_shows_matching_pharmacies(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $listing = $this->listing($medicine, 'Public', PharmacyStatus::Active);
        $this->batch($listing, InventoryBatchStatus::Active, today('Asia/Amman')->addDay()->toDateString(), 10);
        $catalog = self::ENDPOINT.'?group_by=pharmacy&include_map=1&in_stock=';

        $this->getJson($catalog.'0&per_page=6&page=2')->assertOk()
            ->assertJsonPath('meta.view', 'catalog')
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.total', Medicine::where('catalog_status', 'active')->count())
            ->assertJsonCount(6, 'data')
            ->assertJsonCount(1, 'map_points')
            ->assertJsonPath('map_points.0.id', $listing->pharmacy_id);
        $this->getJson($catalog.'1')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $medicine->id);
    }

    public function test_governorate_and_city_scope_the_catalog_pharmacy_results_and_map(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $amman = $this->listing($medicine, 'Amman Center', PharmacyStatus::Active);
        $sahab = $this->listing($medicine, 'Sahab Center', PharmacyStatus::Active);
        $zarqa = $this->listing($medicine, 'Zarqa Center', PharmacyStatus::Active);
        $naour = $this->listing($medicine, 'Naour Without Stock', PharmacyStatus::Active);
        $naour->pharmacy->update(['governorate' => 'Amman', 'city' => 'Naour']);
        $amman->pharmacy->update(['governorate' => 'Amman']);
        $sahab->pharmacy->update(['governorate' => 'Amman', 'city' => 'Sahab', 'latitude' => 31.85, 'longitude' => 36.05]);
        $zarqa->pharmacy->update(['governorate' => 'Zarqa', 'city' => 'Zarqa', 'latitude' => 32.09, 'longitude' => 36.09]);
        foreach ([$amman, $sahab, $zarqa] as $item) {
            $this->batch($item, InventoryBatchStatus::Active, today('Asia/Amman')->addDay()->toDateString(), 5);
        }

        $url = self::ENDPOINT.'?group_by=pharmacy&include_map=1&governorate=Amman';
        $this->getJson($url.'&search=Paracetamol')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonCount(2, 'map_points')
            ->assertJsonPath('cities', ['Amman', 'Sahab', 'Zarqa'])
            ->assertJsonPath('cities_by_governorate.Amman', ['Amman', 'Sahab']);
        $this->getJson($url.'&search=Paracetamol&in_stock=0')->assertOk()
            ->assertJsonPath('cities_by_governorate.Amman', ['Amman', 'Naour', 'Sahab']);
        $this->getJson($url.'&search=not-a-matching-medicine')->assertOk()->assertJsonCount(0, 'cities');
        $this->getJson($url.'&city=Sahab&search=Paracetamol&latitude=29.53&longitude=35.01&radius=2')
            ->assertOk()->assertJsonPath('meta.scope', 'area')->assertJsonCount(1, 'data')->assertJsonCount(1, 'map_points')
            ->assertJsonPath('data.0.id', $sahab->pharmacy_id)->assertJsonPath('map_points.0.id', $sahab->pharmacy_id);
        $separateUrl = self::ENDPOINT.'?group_by=pharmacy&governorate=Amman&city=Sahab&search=Paracetamol&latitude=29.53&longitude=35.01&radius=2';
        $this->getJson($separateUrl)->assertOk()->assertJsonPath('data.0.id', $sahab->pharmacy_id)
            ->assertJsonMissingPath('map_points');
        $this->getJson($separateUrl.'&map_only=1')->assertOk()->assertJsonCount(1, 'map_points')
            ->assertJsonPath('map_points.0.id', $sahab->pharmacy_id)->assertJsonMissingPath('data')
            ->assertJsonMissingPath('cities')->assertJsonMissingPath('meta');
        $this->getJson($url.'&city=Sahab&in_stock=0')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $medicine->id)
            ->assertJsonCount(1, 'map_points')->assertJsonPath('map_points.0.id', $sahab->pharmacy_id);
        $this->getJson($url.'&city=Zarqa&in_stock=0')->assertOk()->assertJsonCount(0, 'data')->assertJsonCount(0, 'map_points');
        $nearAmman = '&search=Paracetamol&latitude=31.95&longitude=35.91';
        $this->getJson($url.$nearAmman.'&radius=2')->assertOk()->assertJsonPath('meta.scope', 'area')
            ->assertJsonCount(2, 'data')->assertJsonCount(2, 'map_points');
        $this->getJson(self::ENDPOINT.'?group_by=pharmacy&include_map=1&radius=all'.$nearAmman)
            ->assertOk()->assertJsonPath('meta.scope', 'nationwide')->assertJsonCount(3, 'data')->assertJsonCount(3, 'map_points');
        $this->getJson(self::ENDPOINT.'?group_by=pharmacy&include_map=1&city=Naour'.$nearAmman)
            ->assertOk()->assertJsonPath('meta.scope', 'area')->assertJsonCount(0, 'data')->assertJsonCount(0, 'map_points');
        $unlisted = $this->listing($medicine, 'Irbid Without Listings', PharmacyStatus::Active, listed: false);
        $unlisted->pharmacy->update(['governorate' => 'Irbid', 'city' => 'Irbid']);
        $this->getJson(self::ENDPOINT.'?group_by=pharmacy&browse_pharmacies=1&radius=all&in_stock=0')
            ->assertOk()->assertJsonCount(5, 'data')->assertJsonMissingPath('cities_by_governorate.Irbid');
        $this->getJson($url.'&browse_pharmacies=1&radius=all&in_stock=0')
            ->assertOk()->assertJsonPath('meta.view', 'pharmacies')->assertJsonCount(3, 'data')->assertJsonCount(3, 'map_points')
            ->assertJsonPath('data.0.listings', []);
        $this->getJson(self::ENDPOINT.'?group_by=pharmacy&governorate=Unknown')
            ->assertUnprocessable()->assertJsonValidationErrors('governorate');
    }

    public function test_matching_packs_are_distinct_scoped_and_independent_of_the_pharmacy_page(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $first = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $expiry = today('Asia/Amman')->addDay()->toDateString();
        for ($i = 1; $i <= 6; $i++) {
            $this->batch($this->listing($first, "A$i", PharmacyStatus::Active), InventoryBatchStatus::Active, $expiry, 3);
        }
        foreach (range(1, 5) as $i) {
            $pack = $first->replicate();
            $pack->name_en = "Paracetamol pack $i";
            $pack->save();
            $item = $this->listing($pack, "Z$i", PharmacyStatus::Active);
            $item->pharmacy->update(['city' => 'Sahab']);
            $this->batch($item, InventoryBatchStatus::Active, $expiry, 2);
        }
        $excluded = Medicine::where('name_en', 'Mawjood Demo Package')->sole();
        $this->batch($this->listing($excluded, 'Pending', PharmacyStatus::Pending), InventoryBatchStatus::Active, $expiry, 3);
        $this->batch($this->listing($excluded, 'Held', PharmacyStatus::Active), InventoryBatchStatus::Active, $expiry, 3, 3);

        $base = self::ENDPOINT.'?group_by=pharmacy&search=Paracetamol&per_page=6';
        $this->getJson($base)->assertOk()->assertJsonMissingPath('matches');
        $page = $this->getJson($base.'&matches=include&include_map=1')->assertOk()
            ->assertJsonPath('meta.total', 11)->assertJsonCount(11, 'map_points')
            ->assertJsonPath('matches.total', 6)->assertJsonCount(4, 'matches.data')
            ->assertJsonPath('matches.last_page', 2)->assertJsonMissingPath('matches.data.0.package_photo_path');
        $this->assertSame([$first->id], collect($page->json('data'))->pluck('listings.0.medicine.id')->unique()->all());
        $this->getJson($base.'&matches=include&page=2')->assertOk()->assertJsonPath('matches', $page->json('matches'));
        $this->getJson($base.'&matches=only&matches_per_page=200')->assertOk()
            ->assertJsonCount(6, 'matches.data')->assertJsonPath('matches.last_page', 1)->assertJsonMissingPath('data');
        $this->getJson($base.'&matches=only&matches_per_page=201')->assertUnprocessable();
        $this->getJson($base.'&matches=include&matches_per_page=200')->assertUnprocessable();
        $more = $this->getJson($base.'&matches=only&matches_page=2')->assertOk()
            ->assertJsonMissingPath('data')->assertJsonMissingPath('map_points')->assertJsonCount(2, 'matches.data');
        $ids = collect($page->json('matches.data'))->concat($more->json('matches.data'))->pluck('id');
        $this->assertCount(6, $ids->unique());
        $this->assertFalse($ids->contains($excluded->id));
        $this->getJson($base.'&matches=include&city=Amman')->assertOk()
            ->assertJsonPath('matches.total', 1)->assertJsonPath('matches.data.0.id', $first->id);
        $this->getJson($base.'&matches=include&in_stock=0')->assertOk()->assertJsonPath('matches.total', 7);
        $this->getJson($base.'&matches=only&matches_page=0')->assertUnprocessable();
        $this->getJson($base.'&matches=unknown')->assertUnprocessable();
    }

    public function test_mixed_favorites_are_atomic_idempotent_and_private(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $listing = $this->listing($medicine, 'Favorites', PharmacyStatus::Active);
        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $other = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $url = '/api/v1/favorites';
        $drug = ['type' => 'medicine', 'id' => $medicine->id];
        $site = ['type' => 'pharmacy', 'id' => $listing->pharmacy_id];
        $invalid = ['type' => 'pharmacy', 'id' => 9999999];
        $this->getJson($url)->assertUnauthorized();
        $this->putJson($url, ['items' => [$drug]])->assertUnauthorized();
        $this->actingAs($customer, 'web')->putJson($url, ['items' => [$drug, $invalid]])->assertUnprocessable();
        $this->getJson($url)->assertExactJson([]);
        $this->putJson($url, ['items' => [$site, $drug, $invalid], 'import' => true])->assertNoContent();
        $this->putJson($url, ['items' => [$drug, $drug, $site]])->assertNoContent();
        $this->getJson($url)->assertJsonCount(2)->assertJsonPath('0.type', 'medicine')->assertJsonPath('1.type', 'pharmacy');
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->getJson($url)->assertExactJson([]);
        $this->putJson($url, ['items' => [$drug], 'remove' => true, 'user_id' => $customer->id])->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson($url)->assertJsonCount(2);
        $this->putJson($url, ['items' => [$site, $drug], 'remove' => true])->assertNoContent();
        $this->getJson($url)->assertExactJson([]);
    }

    public function test_management_accounts_cannot_use_customer_favorites(): void
    {
        $admin = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Admin]);
        $this->actingAs($admin, 'web')->getJson('/api/v1/favorites')->assertForbidden();
        $this->putJson('/api/v1/favorites', ['items' => [['type' => 'medicine', 'id' => 1]], 'remove' => true])->assertForbidden();
    }

    private function listing(Medicine $medicine, string $name, PharmacyStatus $status, bool $listed = true): InventoryItem
    {
        $pharmacy = new Pharmacy([
            'name_en' => $name, 'name_ar' => 'صيدلية', 'license_no' => 'PUBLIC-'.$name,
            'address' => 'Demo address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $pharmacy->status = $status;
        $pharmacy->save();

        return $pharmacy->inventoryItems()->create([
            'medicine_id' => $medicine->id, 'selling_price' => '2.250', 'is_listed' => $listed,
        ]);
    }

    private function batch(InventoryItem $item, InventoryBatchStatus $status, string $expires, int $onHand, int $held = 0): void
    {
        $item->batches()->create([
            'batch_no' => $status->value, 'status' => $status, 'expiry_date' => $expires,
            'quantity_on_hand' => $onHand, 'quantity_held' => $held,
        ]);
    }
}
