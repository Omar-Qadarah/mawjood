<?php

namespace Tests\Feature;

use App\Actions\Reservation\CreateReservationAction;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\InventoryItem;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminReservationTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/admin/reservations';

    public function test_owner_account_lists_are_restricted_to_active_memberships(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-12-14 11:00:00', 'Asia/Amman')->utc());
        $reservation = $this->createReservation();
        $other = $reservation->pharmacy->replicate();
        $other->license_no = 'FOREIGN-OWNER-LIST';
        $other->save();
        $foreignReservation = $reservation->replicate();
        $foreignReservation->fill(['pharmacy_id' => $other->id, 'code' => 'FOREIGN1', 'idempotency_key' => 'foreign-owner-list']);
        $foreignReservation->save();
        $foreignItem = InventoryItem::where('pharmacy_id', $reservation->pharmacy_id)->firstOrFail()->replicate();
        $foreignItem->pharmacy_id = $other->id;
        $foreignItem->save();
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($reservation->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $owner->pharmacies()->attach($other->id, ['role' => 'owner', 'is_active' => false]);
        $this->actingAs($owner, 'web');

        $base = '/api/v1/pharmacy-operations/';
        $this->getJson($base.'reservations')->assertForbidden();
        $this->getJson($base.'reservations?all_owned=1')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $reservation->id);
        $this->getJson($base.'reservations?all_owned=1&today=1')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson($base.'reservations/'.$foreignReservation->id)->assertForbidden();
        $this->getJson($base.'reservations/'.$reservation->id)->assertOk()
            ->assertJsonPath('data.customer.name', $reservation->user->name)
            ->assertJsonPath('data.customer.email', $reservation->user->email)
            ->assertJsonPath('data.customer.phone', $reservation->user->phone);
        $compact = $this->getJson($base.'reservations?all_owned=1&view=table')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $reservation->id)
            ->assertJsonMissingPath('data.0.customer')->assertJsonMissingPath('data.0.customer_note')->assertJsonMissingPath('data.0.user_id')
            ->assertJsonPath('data.0.total', $reservation->pricing()['total'])->json('data.0');
        $this->assertSame($reservation->items()->count(), count($compact['packages']));
        $this->getJson($base.'reservations?all_owned=1&view=table&status=cancelled')
            ->assertOk()->assertJsonCount(0, 'data');
        Storage::fake('local');
        $ownedItem = InventoryItem::where('pharmacy_id', $reservation->pharmacy_id)->orderBy('id')->firstOrFail();
        Storage::disk('local')->put('owner-inventory-photos/'.$ownedItem->id, 'test');
        $this->getJson($base.'inventory-items?all_owned=1&view=table')->assertOk()
            ->assertJsonPath('data.0.photo_url', $base.'inventory-items/'.$ownedItem->id.'/photo')
            ->assertJsonMissing(['id' => $foreignItem->id, 'pharmacy_id' => $other->id])
            ->assertJsonPath('data.0.pharmacy_id', $reservation->pharmacy_id);
        foreach (['reservations', 'inventory-items'] as $endpoint) {
            $this->getJson($base.$endpoint.'?view=table&pharmacy_id='.$other->id)->assertForbidden();
            $this->getJson($base.$endpoint.'?view=window&pharmacy_id='.$other->id)->assertForbidden();
            $this->getJson($base.$endpoint.'?view=window&all_owned=1&column=unknown')->assertUnprocessable();
        }
        $window = $base.'reservations?all_owned=1&view=window';
        $this->getJson($window.'&term=FOREIGN1')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson($window.'&term=%23'.$reservation->id)->assertOk()->assertJsonPath('meta.total', 1);
        foreach (['total', 'status&ranks[]=pending', 'payment&sort=payment', 'region&ranks[]=Amman'] as $column) {
            $this->getJson($window.'&column='.$column)->assertOk()->assertJsonPath('data.0.id', $reservation->id);
        }
        $inventory = $base.'inventory-items?all_owned=1&view=window';
        foreach (['medicine', 'available', 'pharmacy'] as $column) {
            $this->getJson($inventory.'&column='.$column.'&term=%23'.$ownedItem->id)
                ->assertOk()->assertJsonPath('data.0.pharmacy.id', $reservation->pharmacy_id);
        }
        $week = $base.'reservations?all_owned=1&view=week';
        $days = $this->getJson($week)->assertOk()->assertJsonCount(7, 'week.days')
            ->assertJsonMissingPath('week.alerts')->json('week.days');
        $this->assertSame(1, array_sum(array_column($days, 'pending')));
        $this->getJson($week.'&pharmacy_id='.$other->id)->assertForbidden();
        $this->getJson($base.'reservations?all_owned=1&view=bookers')->assertUnprocessable();
        $reservation->update(['status' => ReservationStatus::Completed]);
        $this->getJson($base.'reservations?all_owned=1&today=1')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson($base.'inventory-items?all_owned=1')->assertOk()->assertJsonMissing(['id' => $foreignItem->id]);
        $this->getJson($base.'stock-movements?all_owned=1&inventory_item_id='.$foreignItem->id)->assertOk()->assertJsonPath('total', 0);
        $this->getJson($base.'overview?all_owned=1&dashboard=1')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $reservation->pharmacy_id)->assertJsonPath('data.0.dashboard.counts.pickedUp', 1);
        foreach (['reservations', 'inventory-items', 'stock-movements', 'overview'] as $endpoint) {
            $this->getJson($base.$endpoint.'?all_owned=1&dashboard=1&pharmacy_id='.$other->id)->assertForbidden();
        }

        $owner->pharmacies()->updateExistingPivot($other->id, ['is_active' => true]);
        $other->update(['name_en' => 'AAA Pharmacy']);
        $foreignReservation->forceFill(['created_at' => now()->subDay()])->save();
        $this->getJson($base.'reservations?all_owned=1&view=window')->assertOk()
            ->assertJsonCount(2, 'data')->assertJsonPath('data.0.id', $reservation->id)
            ->assertJsonMissingPath('data.0.customer');
    }

    public function test_week_uses_amman_event_dates_and_scoped_alerts_independent_of_pagination(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-12-14 11:00:00', 'Asia/Amman')->utc());
        $item = $this->createReservation();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->actingAs($admin, 'web');
        $url = self::ENDPOINT.'?view=week';
        foreach (['completed', 'expired', 'confirmed'] as $index => $status) {
            $other = $item->replicate();
            $other->forceFill(['code' => 'WEEK-'.$index, 'idempotency_key' => 'week-'.$index, 'status' => $status,
                'status_changed_at' => '2026-12-13 20:59:59', 'pickup_deadline' => '2026-12-13 21:00:00'])->save();
        }

        $this->getJson($url.'&sort=booked_at&direction=desc')->assertOk()
            ->assertJsonPath('week.today', '2026-12-14')->assertJsonPath('week.days.0.date', '2026-12-12')
            ->assertJsonPath('week.days.1.completed', 1)->assertJsonPath('week.days.1.expired', 1)
            ->assertJsonPath('week.days.2.confirmed', 1)->assertJsonPath('week.days.2.pending', 1)
            ->assertJsonCount(2, 'week.alerts')->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.id', $item->id)->assertJsonMissingPath('data.0.customer');
        $this->getJson($url.'&day=2026-12-13&status=expired')->assertOk()
            ->assertJsonCount(0, 'week.alerts')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.status', 'expired');
        $this->getJson($url.'&page=2&search=WEEK-2')->assertOk()->assertJsonCount(0, 'data')
            ->assertJsonCount(1, 'week.alerts')->assertJsonPath('week.days.2.pending', 0);
        $this->getJson($url.'&day=2026-12-19')->assertUnprocessable();
        $this->getJson($url.'&day=2026-12-11')->assertUnprocessable();
    }

    public function test_admin_can_filter_reservation_status_and_deadlines(): void
    {
        $reservation = $this->createReservation();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->actingAs($admin, 'web');

        $deadline = $reservation->response_deadline->toISOString();
        $this->getJson(self::ENDPOINT.'?status=pending')->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.code', $reservation->code)
            ->assertJsonMissingPath('data.0.held_quantity')
            ->assertJsonPath('data.0.response_deadline', $deadline)
            ->assertJsonMissingPath('data.0.items')
            ->assertJsonMissingPath('data.0.customer');
        $this->getJson(self::ENDPOINT.'?status=expired')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson(self::ENDPOINT.'?status=unknown')->assertUnprocessable()->assertJsonValidationErrors('status');

        $this->patchJson(self::ENDPOINT.'/'.$reservation->id, ['status' => 'confirmed'])->assertStatus(405);
        $this->patchJson('/api/v1/pharmacy-operations/reservations/'.$reservation->id, ['status' => 'confirmed'])->assertForbidden();

        $this->travelTo($reservation->response_deadline);
        $this->artisan('reservations:expire')->assertSuccessful();
        $this->getJson(self::ENDPOINT.'?status=pending')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson(self::ENDPOINT.'?status=expired')->assertOk()->assertJsonPath('data.0.status', 'expired');
    }

    public function test_admin_can_review_reservation_details(): void
    {
        $reservation = $this->createReservation();
        $item = $reservation->items()->firstOrFail();
        $allocation = $item->allocations()->firstOrFail();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);

        $this->actingAs($admin, 'web')->getJson(self::ENDPOINT.'/'.$reservation->id)
            ->assertOk()
            ->assertJsonPath('data.code', $reservation->code)
            ->assertJsonPath('data.customer.name', $reservation->user->name)
            ->assertJsonPath('data.pharmacy.name_en', $reservation->pharmacy->name_en)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.held_quantity', 50)
            ->assertJsonPath('data.items.0.medicine_name_snapshot', $item->medicine_name_snapshot)
            ->assertJsonPath('data.items.0.allocations.0.batch_no', $allocation->batch->batch_no)
            ->assertJsonPath('data.pricing.total', $reservation->pricing()['total'])
            ->assertJsonMissingPath('data.customer.email')
            ->assertJsonMissingPath('data.pickup_code_hash');
    }

    public function test_admin_can_view_confirmed_pickup_deadline(): void
    {
        $reservation = $this->createReservation();
        $pickup = now()->addHours(3)->startOfSecond();
        $reservation->forceFill(['status' => ReservationStatus::Confirmed, 'pickup_deadline' => $pickup])->save();
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]), 'web');

        $this->getJson(self::ENDPOINT.'?status=confirmed')->assertOk()
            ->assertJsonPath('data.0.status', 'confirmed')
            ->assertJsonPath('data.0.pickup_deadline', $pickup->toISOString())
            ->assertJsonMissingPath('data.0.held_quantity');
        $this->getJson(self::ENDPOINT.'/999999')->assertNotFound();
    }

    public function test_governorate_filter_combines_with_completed_status(): void
    {
        $completed = $this->createReservation();
        $completed->pharmacy->update(['governorate' => 'Amman']);
        $completed->update(['status' => ReservationStatus::Completed]);
        $aqaba = Pharmacy::create([
            'name_en' => 'Aqaba Preview', 'name_ar' => 'العقبة', 'license_no' => 'AQ-RESERVATIONS',
            'address' => 'Test address', 'city' => 'Aqaba', 'governorate' => 'Aqaba', 'latitude' => 29.55, 'longitude' => 35,
        ]);
        foreach ([[$aqaba->id, ReservationStatus::Completed], [$completed->pharmacy_id, ReservationStatus::Pending]] as [$pharmacyId, $status]) {
            Reservation::create([
                'code' => 'RES-'.$status->value[0], 'user_id' => $completed->user_id,
                'pharmacy_id' => $pharmacyId, 'status' => $status, 'idempotency_key' => $status->value,
            ]);
        }
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]), 'web');
        $this->getJson(self::ENDPOINT.'?status=completed')->assertOk()->assertJsonPath('meta.total', 2);
        $this->getJson(self::ENDPOINT.'?status=completed&governorate=Amman')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $completed->id);
        $this->getJson(self::ENDPOINT.'?'.http_build_query(['status' => 'completed', 'governorate' => 'Amman', 'search' => $completed->code]))
            ->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson(self::ENDPOINT.'?status=completed&search=Aqaba')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.pharmacy.id', $aqaba->id);
        $this->getJson(self::ENDPOINT.'?search='.rawurlencode('%'))->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson(self::ENDPOINT.'?governorate=unknown')->assertUnprocessable()->assertJsonValidationErrors('governorate');
    }

    public function test_dashboard_and_deadline_filter_use_the_same_upcoming_reservations(): void
    {
        $this->freezeTime();
        $pending = $this->createReservation();
        $now = now();
        $pending->update(['response_deadline' => $now->copy()->addHour()]);

        foreach ([
            ['PICKUP', ReservationStatus::Confirmed, -5, 10],
            ['PASSED', ReservationStatus::Pending, 0, null],
            ['FUTURE', ReservationStatus::Pending, 61, null],
            ['DONE', ReservationStatus::Completed, 20, 20],
        ] as [$code, $status, $responseMinutes, $pickupMinutes]) {
            Reservation::create([
                'code' => $code, 'user_id' => $pending->user_id, 'pharmacy_id' => $pending->pharmacy_id,
                'status' => $status, 'idempotency_key' => $code,
                'response_deadline' => $now->copy()->addMinutes($responseMinutes),
            ])->forceFill([
                'pickup_deadline' => $pickupMinutes === null ? null : $now->copy()->addMinutes($pickupMinutes),
            ])->save();
        }

        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]), 'web');
        $this->getJson('/api/v1/admin/dashboard/summary')->assertOk()->assertJsonPath('upcoming_reservations_count', 2);
        $this->getJson(self::ENDPOINT.'?deadline=upcoming')->assertOk()
            ->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.code', 'PICKUP')
            ->assertJsonPath('data.1.id', $pending->id);
        $this->getJson(self::ENDPOINT.'?deadline=upcoming&status=pending')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $pending->id);
    }

    public function test_admin_can_scope_reservations_and_group_bookers_with_the_same_filters(): void
    {
        $first = $this->createReservation();
        $first->pharmacy->update(['governorate' => 'Amman']);
        $first->forceFill(['created_at' => '2026-09-05 21:30:00'])->save();
        $site = Pharmacy::create([
            'name_en' => 'Second Pharmacy', 'name_ar' => 'الصيدلية الثانية', 'license_no' => 'ADM-RES-2',
            'address' => 'Address', 'city' => 'Amman', 'governorate' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $other = Reservation::create([
            'code' => 'SECOND', 'user_id' => $first->user_id, 'pharmacy_id' => $site->id,
            'status' => ReservationStatus::Completed, 'idempotency_key' => 'second',
        ]);
        $other->forceFill(['created_at' => '2026-09-05 20:30:00', 'status_changed_at' => '2026-09-05 22:00:00'])->save();

        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]), 'web');
        $this->getJson(self::ENDPOINT."?pharmacy_id=$site->id&governorate=Amman")->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $other->id)->assertJsonPath('data.0.pharmacy.name_ar', $site->name_ar);
        $this->getJson(self::ENDPOINT.'?search=%23'.$first->id)->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $first->id);
        $scope = 'governorate=Amman&from=2026-09-06&to=2026-09-06';
        $this->getJson(self::ENDPOINT."?$scope")->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $first->id);
        $this->getJson(self::ENDPOINT."?$scope&date_basis=completed&sort=booked_at")->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $other->id);
        $this->getJson(self::ENDPOINT."?$scope&view=bookers&sort=count")->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $first->user_id)->assertJsonPath('data.0.reservation_count', 1)
            ->assertJsonPath('data.0.last_reserved_at', $first->created_at->toISOString());
        $this->getJson(self::ENDPOINT.'?governorate=Amman&view=bookers&sort=name')->assertOk()
            ->assertJsonPath('data.0.reservation_count', 2);
        $this->getJson(self::ENDPOINT."?$scope&customer_id=$first->user_id")->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $first->id);
        $this->getJson(self::ENDPOINT.'/'.$first->id)->assertOk()->assertJsonPath('data.customer.id', $first->user_id)
            ->assertJsonPath('data.status_history.0.state', 'pending')->assertJsonPath('data.payment_method', 'pickup')
            ->assertJsonMissingPath('data.prescription_image_url')->assertJsonMissingPath('data.picker_id_image_url');
    }

    public function test_only_active_admins_can_read_reservations(): void
    {
        $reservation = $this->createReservation();

        $this->getJson(self::ENDPOINT)->assertUnauthorized();
        $this->getJson(self::ENDPOINT.'/'.$reservation->id)->assertUnauthorized();

        $this->actingAs($reservation->user, 'web');
        $this->getJson(self::ENDPOINT)->assertForbidden();
        $this->getJson(self::ENDPOINT.'/'.$reservation->id)->assertForbidden();

        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => false]), 'web');
        $this->getJson(self::ENDPOINT)->assertForbidden();
        $this->getJson(self::ENDPOINT.'/'.$reservation->id)->assertForbidden();
    }

    private function createReservation(): Reservation
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->seed(DemoMedicineSeeder::class);
        $this->seed(DemoInventorySeeder::class);
        $item = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->sole();

        return app(CreateReservationAction::class)->execute($customer, [
            'pharmacy_id' => $item->pharmacy_id,
            'idempotency_key' => 'admin-reservations-test',
            'items' => [['inventory_item_id' => $item->id, 'quantity' => 50]],
        ]);
    }
}
