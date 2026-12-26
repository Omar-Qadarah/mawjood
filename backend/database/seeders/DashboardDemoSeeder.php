<?php

namespace Database\Seeders;

use App\Actions\Reservation\CancelReservationAction;
use App\Actions\Reservation\CompleteReservationAction;
use App\Actions\Reservation\CreateReservationAction;
use App\Actions\Reservation\ExpireReservationAction;
use App\Actions\Reservation\IssuePickupCodeAction;
use App\Actions\Reservation\ReviewReservationAction;
use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Models\InsuranceCompany;
use App\Models\InventoryBatch;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestDatabaseLock;

final class DashboardDemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('testing') || DB::getDriverName() !== 'mysql'
            || DB::getDatabaseName() !== TestDatabaseLock::DATABASE
            || DB::selectOne('SELECT DATABASE() AS db')->db !== TestDatabaseLock::DATABASE) {
            throw new RuntimeException('Dashboard fixtures require the isolated browser test database.');
        }

        DB::transaction(function () {
            $admin = User::where('email', 'playwright-admin@example.test')->sole();
            $owner = User::where('email', 'playwright-owner@example.test')->sole();
            $pharmacy = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')->sole();
            // The complete scenario commits atomically. Never replenish already sold batches.
            $branches = Pharmacy::whereIn('license_no', ['TEST-DASH-1', 'TEST-DASH-2', 'TEST-DASH-3', 'TEST-DASH-4'])->get();
            if ($branches->isNotEmpty()) {
                if ($branches->count() !== 4 || $branches->contains(fn (Pharmacy $branch) =>
                    ! $branch->memberships()->activeOwners()->where('users.email', 'demo.owner.20261206@mawjood.example.test')->exists()
                    || ! $branch->inventoryItems()->exists() || ! $branch->reservations()->exists()
                )) {
                    throw new RuntimeException('Incomplete dashboard fixtures. Rebuild the isolated test database.');
                }

                return;
            }
            // Record costs before the CRUD fixtures complete their first pickup.
            $this->history($pharmacy, $admin);
            $this->call(AdminCrudDemoSeeder::class);
            $this->directory();
            $this->branches($pharmacy, $owner, $admin);
        });
    }

    private function branches(Pharmacy $source, User $owner, User $admin): void
    {
        $demo = User::firstOrCreate(['email' => 'demo.owner.20261206@mawjood.example.test'], [
            'name' => 'Demo Branch Owner', 'password' => $owner->getAuthPassword(), 'locale' => 'en',
        ]);
        $sites = [
            ['Al Narjes Pharmacy', 'صيدلية النرجس', 'Amman'],
            ['Jasmine Pharmacy', 'صيدلية الياسمين', 'Irbid'],
            ['Olive Pharmacy', 'صيدلية الزيتون', 'Zarqa'],
            ['Coral Pharmacy', 'صيدلية المرجان', 'Aqaba'],
        ];
        $catalog = $source->inventoryItems()->orderBy('id')->take(2)->get();
        foreach ($sites as $index => [$english, $arabic, $region]) {
            $branch = $index + 1;
            $center = config("jordan.$region.center");
            $site = Pharmacy::forceCreate([
                'license_no' => "TEST-DASH-$branch", 'name_ar' => $arabic, 'name_en' => $english,
                'governorate' => $region, 'city' => $region, 'address' => "Demo address, $region",
                'latitude' => $center[0], 'longitude' => $center[1], 'status' => 'active',
                'created_at' => now()->subDays(45),
            ]);
            $demo->pharmacies()->attach($site->id, ['role' => 'owner', 'is_active' => true]);
            foreach ($catalog as $item) {
                $site->inventoryItems()->create([
                    'medicine_id' => $item->medicine_id, 'selling_price' => $item->selling_price + $branch * 0.25,
                    'is_listed' => true, 'stock_verified_at' => now(),
                ]);
            }
            $this->history($site, $admin, $branch);
        }
    }

    private function directory(): void
    {
        foreach (range(1, 14) as $i) {
            $name = "Demo Health Insurance $i";
            InsuranceCompany::firstOrCreate(['name' => $name], ['name_en' => $name, 'name_ar' => "شركة التأمين الصحي التجريبية $i", 'is_active' => $i % 4 !== 0]);
        }
        foreach (Pharmacy::where('status', 'active')->orderBy('id')->limit(12)->get() as $i => $site) {
            DemoPharmacyOwner::ensure($site);
            $ownerId = $site->memberships()->activeOwners()->orderBy('memberships.id')->value('memberships.user_id');
            ReviewRequest::forceCreate([
                'pharmacy_id' => $site->id, 'submitted_by' => $ownerId, 'status' => ReviewRequest::PENDING,
                'type' => ReviewRequest::UPDATE, 'submitted_at' => now()->subHours($i * 9),
                'search_text' => $site->name_en, 'approved_data' => ['address' => $site->address],
                'proposed_data' => ['address' => 'New Street '.($i + 1)],
            ]);
        }
    }

    private function history(Pharmacy $pharmacy, User $admin, int $branch = 0): void
    {
        $items = $pharmacy->inventoryItems()->orderBy('id')->take(2)->get();
        $day = now('Asia/Amman')->startOfDay();
        foreach ($items as $index => $item) {
            $cost = $item->selling_price * (($index === 0 ? 0.55 : 0.73) - $branch * 0.04);
            InventoryBatch::where('inventory_item_id', $item->id)->update(['purchase_unit_cost' => $cost, 'purchase_currency' => 'JOD']);
            $batch = InventoryBatch::create([
                'inventory_item_id' => $item->id, 'batch_no' => 'MONTH26-'.$item->id,
                'expiry_date' => $day->copy()->addMonths(9), 'status' => 'active', 'quantity_on_hand' => 1300,
                'quantity_held' => 0, 'purchase_currency' => 'JOD', 'purchase_unit_cost' => $cost,
            ]);
            DB::table('inventory_movements')->insert([
                'batch_id' => $batch->id, 'type' => 'receipt', 'quantity' => 1300, 'reason' => 'Monthly test stock',
                'reference' => $batch->batch_no, 'created_by' => $admin->id, 'created_at' => now()->subDays(32),
            ]);
        }
        $buyers = [];
        for ($i = 0; $i < 16; $i++) {
            $buyers[] = User::firstOrCreate(['email' => "month26-$branch-$i@example.test"], [
                'name' => 'Demo Customer '.($i + 1), 'password' => bin2hex(random_bytes(22)), 'locale' => $i % 2 ? 'ar' : 'en',
            ])->refresh();
        }
        // Distinct daily sales cycles for the stock fixture and each demo branch.
        $stride = [7, 3, 4, 7, 5][$branch];
        $cycle = $branch === 0 ? 9 : 5 + $branch * 2;
        $baseline = $branch === 0 ? 4 : 2;
        // Future outcomes are simulations for browsing the calendar, never live sales.
        for ($offset = -29; $offset <= 30; $offset++) {
            $count = $baseline + (($offset + 31) * $stride + $branch) % $cycle;
            $states = array_fill(0, $count, ReservationStatus::Completed);
            array_push($states, ReservationStatus::Rejected, ReservationStatus::Cancelled, ReservationStatus::Expired);
            if ($offset >= 0) {
                array_push($states, ReservationStatus::Pending, ReservationStatus::Confirmed);
            }
            foreach ($states as $j => $state) {
                $time = $offset === 0 ? now()->subSeconds(count($states) - $j) : $day->copy()->addDays($offset)->setTime(8 + $j % 13, $j * 13 % 60)->utc();
                Date::withTestNow($time, fn () => $this->book($admin, $buyers[($offset + 32 + $j) % 16], $pharmacy,
                    $items[($j + $offset + 30) % 2]->id, 1 + ($j * 2 + $offset + 30 + $branch) % 3, "month26-$branch-$offset-$j", $state));
            }
        }
        if ($branch !== 0) {
            return;
        }
        $customer = User::where('email', 'playwright-customer@example.test')->sole();
        foreach ([3, 6, 2, 5, 3, 7, 4] as $i => $count) {
            for ($j = 0; $j < $count; $j++) {
                $state = $j === 0 && $i % 2 === 1 ? ReservationStatus::Pending : ReservationStatus::Completed;
                Date::withTestNow(now()->subDays(6 - $i)->subSeconds($j), fn () => $this->book($admin, $customer, $pharmacy, $items[0]->id, 1 + $j % 2, "chart-demo-$i-$j", $state));
            }
        }
    }

    private function book(User $admin, User $buyer, Pharmacy $pharmacy, int $item, int $quantity, string $key, ReservationStatus $status): void
    {
        $booking = app(CreateReservationAction::class)->execute($buyer, [
            'idempotency_key' => $key, 'pharmacy_id' => $pharmacy->id,
            'items' => [['inventory_item_id' => $item, 'quantity' => $quantity]],
        ]);
        if ($status === ReservationStatus::Pending) {
            return;
        }
        if ($status === ReservationStatus::Expired) {
            Date::withTestNow(now()->addMinutes(35), fn () => app(ExpireReservationAction::class)->execute($booking->id, $buyer->id, now()));

            return;
        }
        if ($status === ReservationStatus::Cancelled) {
            app(CancelReservationAction::class)->execute($booking, $admin);

            return;
        }
        if ($status === ReservationStatus::Rejected) {
            app(ReviewReservationAction::class)->execute($booking, $admin, $status, ReservationDeclineReason::UnableToFulfill);

            return;
        }
        $booking = app(ReviewReservationAction::class)->execute($booking, $admin, ReservationStatus::Confirmed, null);
        if ($status === ReservationStatus::Completed) {
            $code = app(IssuePickupCodeAction::class)->execute($booking, $buyer);
            app(CompleteReservationAction::class)->execute($booking, $admin, $code);
        }
    }
}
