<?php

namespace Tests\Feature;

use App\Enums\InventoryBatchStatus;
use App\Enums\PlatformRole;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminInventoryTest extends TestCase
{
    use RefreshDatabase;

    private int $pharmacyId;

    private const ENDPOINT = '/api/v1/pharmacy-operations/inventory-items';

    public function test_admin_can_filter_by_pharmacy_and_search_for_a_batch_or_medicine(): void
    {
        $this->actingAs($this->seedInventory(), 'web');
        $demo = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')->sole();
        $other = Pharmacy::create([
            'name_en' => 'Other pharmacy', 'name_ar' => 'صيدلية أخرى', 'license_no' => 'OTHER-INVENTORY',
            'address' => 'Other address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $medicineId = $demo->inventoryItems()->firstOrFail()->medicine_id;
        $other->inventoryItems()->create(['medicine_id' => $medicineId, 'selling_price' => '2.000', 'is_listed' => false]);

        auth()->user()->pharmacies()->attach($other->id, ['role' => 'owner', 'is_active' => true]);
        $this->getJson(self::ENDPOINT)->assertForbidden();
        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$this->pharmacyId)->assertOk()
            ->assertJsonPath('meta.total', 3)->assertJsonMissingPath('data.0.batches');
        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$other->id)->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.available_quantity', 0)
            ->assertJsonPath('data.0.is_listed', false);

        foreach (['DEMO-PAR-02', 'Demo Paracetamol Tablets'] as $search) {
            $query = http_build_query(['pharmacy_id' => $demo->id, 'search' => $search]);
            $this->getJson(self::ENDPOINT.'?'.$query)->assertOk()->assertJsonPath('meta.total', 1)
                ->assertJsonPath('data.0.medicine.name_en', 'Demo Paracetamol Tablets');
        }
        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$other->id.'&search=OTHER-INVENTORY&listing=listed')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$other->id.'&search=OTHER-INVENTORY&listing=unlisted')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$other->id.'&search=OTHER-INVENTORY')->assertOk()
            ->assertJsonPath('data.0.pharmacy.id', $other->id);
        $this->getJson(self::ENDPOINT.'?pharmacy_id=999999')->assertForbidden();
    }

    public function test_available_quantity_agrees_between_list_and_details_and_excludes_ineligible_stock(): void
    {
        $this->actingAs($this->seedInventory(), 'web');
        $item = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole();
        $today = today('Asia/Amman');
        $item->batches()->where('batch_no', 'DEMO-PAR-01')->firstOrFail()->update([
            'expiry_date' => $today->toDateString(), 'quantity_held' => 5,
        ]);
        $item->batches()->create([
            'batch_no' => 'EXPIRED-TEST', 'expiry_date' => $today->copy()->subDay()->toDateString(),
            'quantity_on_hand' => 12, 'status' => InventoryBatchStatus::Active,
        ]);
        foreach ([InventoryBatchStatus::Damaged, InventoryBatchStatus::Recalled, InventoryBatchStatus::Inactive] as $status) {
            $item->batches()->create([
                'batch_no' => $status->value, 'expiry_date' => $today->copy()->addDay()->toDateString(),
                'quantity_on_hand' => 12, 'status' => $status,
            ]);
        }

        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$this->pharmacyId.'&search=DEMO-PAR-01')->assertOk()
            ->assertJsonPath('data.0.available_quantity', 67);
        $detail = $this->getJson(self::ENDPOINT.'/'.$item->id)->assertOk()
            ->assertJsonPath('data.available_quantity', 67)->assertJsonCount(6, 'data.batches');
        $batches = collect($detail->json('data.batches'))->keyBy('batch_no');
        $this->assertSame(43, $batches['DEMO-PAR-01']['available_quantity']);
        $this->assertSame(5, $batches['DEMO-PAR-01']['quantity_held']);
        foreach (['EXPIRED-TEST', 'damaged', 'recalled', 'inactive'] as $batchNo) {
            $this->assertSame(0, $batches[$batchNo]['available_quantity']);
        }

        $quarantined = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Cetirizine Tablets'))->sole();
        $this->getJson(self::ENDPOINT.'/'.$quarantined->id)->assertOk()
            ->assertJsonPath('data.available_quantity', 0)
            ->assertJsonPath('data.batches.0.status', 'quarantined')
            ->assertJsonPath('data.batches.0.available_quantity', 0);
        $this->getJson(self::ENDPOINT.'/999999')->assertNotFound();
    }

    public function test_todays_remaining_pickups_ignore_chart_dates_and_stop_at_amman_midnight(): void
    {
        $this->actingAs($this->seedInventory(), 'web');
        $this->travelTo(now('Asia/Amman')->setTime(21, 0)->utc());
        $midnight = today('Asia/Amman')->addDay()->utc();
        foreach ([now(), $midnight->copy()->subSecond(), $midnight] as $index => $deadline) {
            Reservation::forceCreate([
                'pharmacy_id' => $this->pharmacyId, 'user_id' => auth('web')->id(),
                'code' => 'PICKUP'.$index, 'idempotency_key' => 'today-'.$index,
                'status' => 'confirmed', 'pickup_deadline' => $deadline,
            ]);
        }

        $url = '/api/v1/pharmacy-operations/overview?dashboard=1&pharmacy_id='.$this->pharmacyId;
        foreach ([-7, 0, 7] as $offset) {
            $day = today('Asia/Amman')->addDays($offset)->toDateString();
            $this->getJson($url."&from=$day&to=$day")->assertOk()
                ->assertJsonPath('dashboard.counts.pickups', 1);
        }
    }

    public function test_owner_overview_matches_the_selected_pharmacys_filtered_lists(): void
    {
        $owner = $this->seedInventory();
        $this->actingAs($owner, 'web');
        $item = InventoryItem::query()->firstOrFail();
        $item->batches()->create([
            'batch_no' => 'OVERVIEW-EXPIRY', 'expiry_date' => today('Asia/Amman')->addDays(30)->toDateString(),
            'quantity_on_hand' => 2, 'status' => InventoryBatchStatus::Active,
        ]);
        $other = Pharmacy::create([
            'name_en' => 'Other overview pharmacy', 'name_ar' => 'Other overview pharmacy', 'license_no' => 'OVERVIEW-OTHER',
            'address' => 'Test address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $reservations = [
            [$this->pharmacyId, 'PENDING-1', 'pending', now()->addMinutes(30)],
            [$this->pharmacyId, 'P-LATE', 'pending', now()->subMinute()],
            [$this->pharmacyId, 'CONFIRM-1', 'confirmed', now()->addMinutes(30)],
            [$other->id, 'PENDING-2', 'pending', now()->addMinutes(30)],
        ];
        foreach ($reservations as [$site, $code, $status, $deadline]) {
            Reservation::create([
                'pharmacy_id' => $site, 'user_id' => $owner->id, 'code' => $code,
                'idempotency_key' => $code, 'status' => $status, 'response_deadline' => $deadline,
            ]);
        }

        $base = '/api/v1/pharmacy-operations';
        $scope = '?pharmacy_id='.$this->pharmacyId;
        $overview = $this->getJson($base.'/overview'.$scope)->assertOk()->json('data');
        $this->assertSame(['pending_reservations' => 2, 'awaiting_response' => 1, 'upcoming_reservations' => 1, 'low_stock_listings' => 1, 'expiring_batches' => 1], $overview);
        $this->getJson($base.'/reservations'.$scope.'&status=pending')->assertOk()->assertJsonPath('meta.total', $overview['pending_reservations']);
        $this->getJson($base.'/reservations'.$scope.'&deadline=upcoming')->assertOk()->assertJsonPath('meta.total', $overview['upcoming_reservations']);
        $this->getJson($base.'/reservations'.$scope.'&deadline=awaiting_response')->assertOk()
            ->assertJsonPath('meta.total', $overview['awaiting_response'])->assertJsonPath('data.0.code', 'PENDING-1');
        $this->getJson(self::ENDPOINT.$scope.'&stock=low')->assertOk()->assertJsonPath('meta.total', $overview['low_stock_listings']);
        $this->getJson($base.'/inventory-batches/expiring'.$scope)->assertOk()->assertJsonPath('meta.total', $overview['expiring_batches']);
        $this->getJson($base.'/overview?pharmacy_id='.$other->id)->assertForbidden();
        $this->getJson($base.'/overview')->assertForbidden();
        $this->getJson($base.'/overview'.$scope.'&dashboard=1')->assertOk()
            ->assertJsonCount(14, 'dashboard.series')
            ->assertJsonPath('dashboard.counts.pending', 1)
            ->assertJsonPath('dashboard.counts.bookings', 3)
            ->assertJsonPath('dashboard.series.13.bookings', 3)
            ->assertJsonPath('dashboard.queue.0.code', 'PENDING-1');
        $this->getJson($base.'/overview?pharmacy_id='.$other->id.'&dashboard=1')->assertForbidden();

        $this->getJson($base.'/attention?pharmacy_id='.$other->id)->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $this->pharmacyId)
            ->assertJsonPath('data.0.awaiting_response', $overview['awaiting_response'])
            ->assertJsonPath('data.0.upcoming_reservations', $overview['upcoming_reservations'])
            ->assertJsonPath('data.0.low_stock_listings', $overview['low_stock_listings'])
            ->assertJsonPath('data.0.expiring_batches', $overview['expiring_batches']);

        $past = now('Asia/Amman')->startOfMonth()->subMonths(2)->addHour();
        Reservation::where('code', 'P-LATE')->update(['created_at' => $past->copy()->utc()]);
        foreach ([$scope => 'dashboard.series', '?all_owned=1' => 'data.0.dashboard.series'] as $query => $series) {
            $this->getJson($base.'/overview'.$query.'&dashboard=1&period=all')->assertOk()
                ->assertJsonCount(3, $series)
                ->assertJsonPath($series.'.0.date', $past->toDateString())
                ->assertJsonPath($series.'.0.bookings', 1)
                ->assertJsonPath($series.'.1.bookings', 0)
                ->assertJsonPath($series.'.2.bookings', 2);
        }

        $date = $past->toDateString();
        $this->getJson($base.'/overview'.$scope."&dashboard=1&from=$date&to=$date")->assertOk()
            ->assertJsonCount(1, 'dashboard.series')->assertJsonPath('dashboard.series.0.bookings', 1);
        $this->getJson($base.'/overview'.$scope.'&from=2026-02-02&to=2026-02-01')->assertUnprocessable();
        $this->getJson($base.'/overview'.$scope.'&from=2024-01-01&to=2026-02-01')->assertUnprocessable();

        $owner->pharmacies()->attach($other->id, ['role' => 'owner', 'is_active' => false]);
        $this->getJson($base.'/attention')->assertOk()->assertJsonCount(1, 'data');

        $owner->pharmacies()->updateExistingPivot($other->id, ['is_active' => true]);
        $sites = collect($this->getJson($base.'/attention')->assertOk()->assertJsonCount(2, 'data')->json('data'))->keyBy('id');
        $this->assertSame(1, $sites[$other->id]['awaiting_response']);
        $this->assertSame('pending', $sites[$other->id]['status']);
        $this->assertSame(0, $sites[$other->id]['low_stock_listings']);

        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson($base.'/attention')->assertForbidden();
    }

    public function test_owner_trend_uses_completed_sales_and_groups_by_jordan_date(): void
    {
        $owner = $this->seedInventory();
        $this->actingAs($owner, 'web');
        $other = Pharmacy::create([
            'name_en' => 'Another trend pharmacy', 'name_ar' => 'صيدلية أخرى', 'license_no' => 'TREND-OTHER',
            'address' => 'Test address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $today = \Carbon\CarbonImmutable::today('Asia/Amman');
        $recent = $today->addMinute();
        $older = $today->subDays(12);
        $pastMonth = $today->startOfMonth()->subMonth()->startOfMonth();
        foreach ([
            [$this->pharmacyId, $recent, 'completed', 'JOD', '10.250'],
            [$this->pharmacyId, $recent, 'pending', 'JOD', '100.000'],
            [$this->pharmacyId, $recent, 'completed', 'USD', '200.000'],
            [$this->pharmacyId, $older, 'completed', 'JOD', '5.000'],
            [$this->pharmacyId, $pastMonth, 'completed', 'JOD', '3.000'],
            [$other->id, $recent, 'completed', 'JOD', '300.000'],
        ] as $index => [$pharmacy, $at, $status, $currency, $subtotal]) {
            Reservation::create([
                'pharmacy_id' => $pharmacy, 'user_id' => $owner->id, 'code' => 'TREND-'.$index,
                'idempotency_key' => 'trend-'.$index, 'status' => $status, 'status_changed_at' => $at->utc(),
                'subtotal' => $subtotal, 'service_fee' => '0.500', 'pricing_currency' => $currency,
            ]);
        }

        $path = '/api/v1/pharmacy-operations/overview?pharmacy_id='.$this->pharmacyId;
        $sevenDays = $this->getJson($path.'&period=7')->assertOk()->assertJsonCount(7, 'trend')
            ->assertJsonPath('trend.6.date', $today->toDateString())->assertJsonPath('trend.6.sales', '10.250')
            ->assertJsonPath('trend.6.completed_reservations', 2)
            ->assertJsonPath('trend.6.gross_profit', null)->assertJsonPath('trend.6.excluded_from_profit', 2);
        $this->assertSame(2, array_sum(array_column($sevenDays->json('trend'), 'completed_reservations')));
        $thirtyDays = collect($this->getJson($path.'&period=30')->assertOk()->assertJsonCount(30, 'trend')->json('trend'))->keyBy('date');
        $this->assertSame('5.000', $thirtyDays[$older->toDateString()]['sales']);
        $all = collect($this->getJson($path.'&period=all')->assertOk()->json('trend'))->keyBy('date');
        $this->assertGreaterThanOrEqual(1, $all[$pastMonth->toDateString()]['completed_reservations']);
        $this->assertSame(4, $all->sum('completed_reservations'));
        $this->getJson($path.'&period=invalid')->assertUnprocessable()->assertJsonValidationErrors('period');
        $this->getJson('/api/v1/pharmacy-operations/overview?pharmacy_id='.$other->id.'&period=30')->assertForbidden();
    }

    public function test_low_stock_filter_uses_available_packages(): void
    {
        $this->actingAs($this->seedInventory(), 'web');
        $low = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Suspension'))->sole();
        $low->batches()->sole()->update(['quantity_held' => 11]);
        $low->batches()->create([
            'batch_no' => 'LOW-STOCK-EXPIRED', 'expiry_date' => today('Asia/Amman')->subDay()->toDateString(),
            'quantity_on_hand' => 20, 'status' => InventoryBatchStatus::Active,
        ]);

        $response = $this->getJson(self::ENDPOINT.'?pharmacy_id='.$this->pharmacyId.'&stock=low')->assertOk()->assertJsonPath('meta.total', 2);
        $this->assertEqualsCanonicalizing([0, 5], array_column($response->json('data'), 'available_quantity'));

        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$this->pharmacyId.'&stock=low&search=Suspension')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $low->id);
        $this->getJson(self::ENDPOINT.'?pharmacy_id='.$this->pharmacyId.'&stock=unknown')->assertUnprocessable()->assertJsonValidationErrors('stock');
    }

    public function test_upcoming_batch_expiry_counts_batches_individually(): void
    {
        $this->actingAs($this->seedInventory(), 'web');
        $item = InventoryItem::query()->firstOrFail();
        $today = today('Asia/Amman');
        foreach ([
            ['EXP-TODAY', 0, 1, InventoryBatchStatus::Active],
            ['EXP-DAY-30', 30, 2, InventoryBatchStatus::Quarantined],
            ['EXP-PAST', -1, 1, InventoryBatchStatus::Active],
            ['EXP-DAY-31', 31, 1, InventoryBatchStatus::Active],
            ['EXP-EMPTY', 10, 0, InventoryBatchStatus::Active],
        ] as [$batchNo, $days, $onHand, $status]) {
            $item->batches()->create([
                'batch_no' => $batchNo, 'expiry_date' => $today->copy()->addDays($days)->toDateString(),
                'quantity_on_hand' => $onHand, 'status' => $status,
            ]);
        }

        $endpoint = '/api/v1/pharmacy-operations/inventory-batches/expiring';
        $response = $this->getJson($endpoint.'?pharmacy_id='.$this->pharmacyId)->assertOk()->assertJsonPath('meta.total', 2);
        $response->assertJsonPath('data.0.batch_no', 'EXP-TODAY')->assertJsonPath('data.0.item.id', $item->id)
            ->assertJsonPath('data.1.batch_no', 'EXP-DAY-30')->assertJsonPath('data.1.item.id', $item->id);

        $this->getJson($endpoint.'?'.http_build_query(['pharmacy_id' => $item->pharmacy_id, 'search' => 'EXP-DAY']))
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.batch_no', 'EXP-DAY-30');
        $this->getJson($endpoint.'?pharmacy_id='.$this->pharmacyId.'&listing=unlisted')->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_owner_manages_inventory_listings_without_removing_stock_history(): void
    {
        $this->actingAs($this->seedInventory(), 'web');
        $existing = InventoryItem::query()->firstOrFail();
        $medicine = Medicine::query()->whereDoesntHave('inventoryItems')->firstOrFail();
        $payload = [
            'pharmacy_id' => $existing->pharmacy_id, 'medicine_id' => $medicine->id,
            'selling_price' => '1.750', 'is_listed' => true,
        ];
        $created = $this->postJson(self::ENDPOINT, $payload)->assertCreated()
            ->assertJsonPath('data.selling_price', '1.750')
            ->assertJsonPath('data.available_quantity', 0);
        $id = $created->json('data.id');
        $this->postJson(self::ENDPOINT, $payload)->assertConflict();
        $this->patchJson(self::ENDPOINT.'/'.$id, ['selling_price' => '1.2345', 'is_listed' => false])
            ->assertUnprocessable()->assertJsonValidationErrors('selling_price');
        $this->patchJson(self::ENDPOINT.'/'.$id, ['selling_price' => '2.125', 'is_listed' => false])
            ->assertOk()->assertJsonPath('data.is_listed', false)->assertJsonPath('data.selling_price', '2.125');
        $this->patchJson(self::ENDPOINT.'/'.$id, [
            'selling_price' => '1.750', 'is_listed' => true, 'expected_price' => '1.750', 'expected_listed' => true,
        ])->assertConflict();
        $this->assertDatabaseHas('inventory_items', ['id' => $id, 'selling_price' => '2.125', 'is_listed' => false]);
        $this->deleteJson(self::ENDPOINT.'/'.$existing->id)->assertConflict();
        $this->assertDatabaseHas('inventory_items', ['id' => $existing->id]);
        $this->deleteJson(self::ENDPOINT.'/'.$id)->assertNoContent();
        $this->getJson(self::ENDPOINT.'/'.$id)->assertNotFound();
    }

    public function test_owner_catalog_lists_only_unlisted_packages_for_the_owned_pharmacy(): void
    {
        $owner = $this->seedInventory();
        $this->actingAs($owner, 'web');
        $existing = InventoryItem::query()->with('medicine')->firstOrFail();
        $candidate = Medicine::query()->whereDoesntHave('inventoryItems')->firstOrFail();
        $path = '/api/v1/pharmacy-operations/inventory-catalog?';
        $this->getJson($path.http_build_query(['pharmacy_id' => $this->pharmacyId, 'search' => $candidate->name_en]))
            ->assertOk()->assertJsonFragment(['id' => $candidate->id, 'name_en' => $candidate->name_en]);
        $this->getJson($path.http_build_query(['pharmacy_id' => $this->pharmacyId, 'search' => $existing->medicine->name_en]))
            ->assertOk()->assertJsonMissing(['id' => $existing->medicine_id]);

        $other = Pharmacy::create([
            'name_en' => 'Outside pharmacy', 'name_ar' => 'Outside pharmacy', 'license_no' => 'OUTSIDE-CATALOG',
            'address' => 'Other address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $this->getJson($path.'pharmacy_id='.$other->id)->assertForbidden();
        $this->postJson(self::ENDPOINT, [
            'pharmacy_id' => $other->id, 'medicine_id' => $candidate->id,
            'selling_price' => '1.750', 'is_listed' => true,
        ])->assertForbidden();
    }

    public function test_customer_cannot_access_inventory_list_or_batch_details(): void
    {
        $this->seedInventory();
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($customer, 'web')->getJson(self::ENDPOINT)->assertForbidden();
        $this->getJson(self::ENDPOINT.'/'.InventoryItem::query()->value('id'))->assertForbidden();
        $this->getJson('/api/v1/pharmacy-operations/inventory-batches/expiring')->assertForbidden();
    }

    public function test_platform_admin_and_unrelated_owner_cannot_read_internal_stock(): void
    {
        $this->seedInventory();
        $item = InventoryItem::query()->firstOrFail();
        $admin = User::where('platform_role', PlatformRole::Admin->value)->firstOrFail();
        $this->actingAs($admin, 'web')->getJson(self::ENDPOINT.'/'.$item->id)->assertForbidden();
        $this->getJson('/api/v1/admin/inventory-items')->assertNotFound();
        $this->getJson('/api/v1/admin/dashboard/summary')->assertOk()
            ->assertJsonMissingPath('low_stock_count')->assertJsonMissingPath('expiring_batches_count');

        $otherPharmacy = Pharmacy::create([
            'name_en' => 'Other pharmacy', 'name_ar' => 'صيدلية أخرى', 'license_no' => 'OTHER-OWNER',
            'address' => 'Other address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $otherOwner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $otherOwner->pharmacies()->attach($otherPharmacy->id, ['role' => 'owner', 'is_active' => true]);
        $this->app['auth']->forgetGuards();
        $this->actingAs($otherOwner, 'web')->getJson(self::ENDPOINT.'/'.$item->id.'?pharmacy_id='.$otherPharmacy->id)->assertForbidden();
    }

    public function test_guest_cannot_access_inventory(): void
    {
        $this->getJson(self::ENDPOINT)->assertUnauthorized();
        $this->getJson('/api/v1/pharmacy-operations/inventory-batches/expiring')->assertUnauthorized();
    }

    public function test_private_inventory_photo_upload_read_and_removal_are_scoped_to_the_owner(): void
    {
        Storage::fake('local');
        $owner = $this->seedInventory();
        $item = InventoryItem::where('pharmacy_id', $this->pharmacyId)->firstOrFail();
        $url = self::ENDPOINT.'/'.$item->id.'/photo';
        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII=');
        $image = fn () => UploadedFile::fake()->createWithContent('medicine.png', $bytes);

        $this->actingAs($owner, 'web')->getJson($url)->assertNotFound();
        $this->postJson($url, ['image' => 'invalid'])->assertUnprocessable();
        $this->postJson($url, ['image' => $image()])->assertNoContent();
        $this->assertSame($bytes, $this->get($url)->assertOk()->streamedContent());

        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->getJson($url)->assertForbidden();
        $this->postJson($url, ['image' => $image()])->assertForbidden();
        $this->deleteJson($url)->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->deleteJson($url)->assertNoContent();
        $this->getJson($url)->assertNotFound();
    }

    private function seedInventory(): User
    {
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed(DemoMedicineSeeder::class);
        $this->seed(DemoInventorySeeder::class);

        $this->pharmacyId = (int) InventoryItem::query()->value('pharmacy_id');
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($this->pharmacyId, ['role' => 'owner', 'is_active' => true]);

        return $owner;
    }
}
