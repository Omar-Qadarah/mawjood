<?php

namespace Tests\Feature;

use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DashboardSummaryTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_sees_totals_and_the_five_newest_pharmacies(): void
    {
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $createdAt = now();
        $ids = [];
        for ($number = 1; $number <= 6; $number++) {
            $pharmacy = new Pharmacy([
                'name_ar' => 'صيدلية الاختبار',
                'name_en' => 'Test Pharmacy '.$number,
                'license_no' => 'DASHBOARD-'.$number,
                'address' => 'Test Address',
                'city' => $number === 3 ? 'Irbid' : 'Amman',
                'governorate' => $number === 3 ? 'Irbid' : 'Amman',
                'latitude' => 31.95,
                'longitude' => 35.93,
            ]);
            $pharmacy->created_at = $createdAt->copy()->subDays($number === 6 ? 65 : ($number <= 2 ? 0 : $number));
            $pharmacy->status = $number === 2 ? PharmacyStatus::Active : PharmacyStatus::Pending;
            $pharmacy->save();
            $ids[$number] = $pharmacy->id;
        }

        $customer = User::factory()->create();
        $olderCustomer = User::factory()->create();
        $outsideCustomer = User::factory()->create();
        foreach ([
            ['TODAY', ReservationStatus::Completed, '0.125', 'JOD', now()],
            ['IRBID', ReservationStatus::Completed, '0.250', 'JOD', now()],
            ['YESTERDAY', ReservationStatus::Completed, '1.500', 'JOD', now()->subDay()],
            ['pending', ReservationStatus::Pending, '8.000', 'JOD', now()],
            ['OTHER', ReservationStatus::Completed, '4.000', 'USD', now()],
            ['OLDER', ReservationStatus::Completed, '2.750', 'USD', now()->subDays(12)],
            ['OUTSIDE', ReservationStatus::Completed, '9.000', 'JOD', now()->subDays(30)],
        ] as [$code, $status, $fee, $currency, $date]) {
            Reservation::forceCreate([
                'code' => $code,
                'user_id' => match ($code) {
                    'OLDER' => $olderCustomer->id,
                    'OUTSIDE' => $outsideCustomer->id,
                    default => $customer->id,
                },
                'created_at' => $date,
                'pharmacy_id' => $ids[in_array($code, ['IRBID', 'OLDER'], true) ? 3 : 2],
                'status' => $status,
                'idempotency_key' => $code,
                'status_changed_at' => $date,
                'subtotal' => '20.000',
                'service_fee' => $fee,
                'pricing_currency' => $currency,
            ]);
        }

        $response = $this->actingAs($admin, 'web')
            ->getJson('/api/v1/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('counts', ['total' => 6, 'pending' => 5, 'active' => 1, 'suspended' => 0])
            ->assertJsonPath('completed_reservations_count', 6)
            ->assertJsonPath('reserving_customers', [7 => 1, 30 => 2, 'all' => 3])
            ->assertJsonPath('trends_by_governorate.Amman.reserving_customers', [7 => 1, 30 => 1, 'all' => 2])
            ->assertJsonPath('trends_by_governorate.Irbid.reserving_customers', [7 => 1, 30 => 2, 'all' => 2])
            ->assertJsonPath('trends_by_governorate.Aqaba.reserving_customers', [7 => 0, 30 => 0, 'all' => 0])
            ->assertJsonCount(30, 'completed_reservations')
            ->assertJsonPath('completed_reservations.0.total', 0)
            ->assertJsonPath('completed_reservations.29.total', 3)
            ->assertJsonPath('trends_by_governorate.Amman.completed_reservations.29.total', 2)
            ->assertJsonPath('trends_by_governorate.Irbid.completed_reservations.17.total', 1)
            ->assertJsonPath('trends_by_governorate.Irbid.service_fee_revenue.17.total', '0.000')
            ->assertJsonPath('trends_by_governorate.Irbid.completed_reservations.29.total', 1)
            ->assertJsonPath('trends_by_governorate.Aqaba.completed_reservations.29.total', 0)
            ->assertJsonCount(30, 'service_fee_revenue')
            ->assertJsonPath('service_fee_revenue.0.total', '0.000')
            ->assertJsonPath('service_fee_revenue.28.total', '1.500')
            ->assertJsonPath('service_fee_revenue.29.total', '0.375')
            ->assertJsonCount(12, 'trends_by_governorate')
            ->assertJsonCount(30, 'trends_by_governorate.Amman.service_fee_revenue')
            ->assertJsonPath('trends_by_governorate.Amman.service_fee_revenue.28.total', '1.500')
            ->assertJsonPath('trends_by_governorate.Amman.service_fee_revenue.29.total', '0.125')
            ->assertJsonPath('trends_by_governorate.Irbid.service_fee_revenue.29.total', '0.250')
            ->assertJsonPath('trends_by_governorate.Amman.registrations.26.total', 0)
            ->assertJsonPath('trends_by_governorate.Irbid.registrations.26.total', 1)
            ->assertJsonPath('trends_by_governorate.Aqaba.service_fee_revenue.29.total', '0.000')
            ->assertJsonPath('trends_by_governorate.Aqaba.registrations.29.total', 0)
            ->assertJsonCount(5, 'recent_pharmacies')
            ->assertJsonPath('recent_pharmacies.0.id', $ids[2])
            ->assertJsonPath('recent_pharmacies.1.id', $ids[1])
            ->assertJsonPath('recent_pharmacies.4.id', $ids[5]);

        $this->assertSame(6, array_sum(array_column($response->json('all_time.registrations'), 'total')));
        $this->assertSame(5, array_sum(array_column($response->json('registrations'), 'total')));
        $this->assertSame(6, array_sum(array_column($response->json('all_time.completed_reservations'), 'total')));
        $this->assertEqualsWithDelta(10.875, array_sum(array_column($response->json('all_time.service_fee_revenue'), 'total')), 0.0001);
        $this->assertSame(4, array_sum(array_column($response->json('trends_by_governorate.Amman.all_time.completed_reservations'), 'total')));
        $this->assertSame(0, array_sum(array_column($response->json('trends_by_governorate.Aqaba.all_time.registrations'), 'total')));
    }

    public function test_customer_cannot_view_dashboard_summary(): void
    {
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);

        $this->actingAs($customer, 'web')
            ->getJson('/api/v1/admin/dashboard/summary')
            ->assertForbidden();
    }

    public function test_guest_cannot_view_dashboard_summary(): void
    {
        $this->getJson('/api/v1/admin/dashboard/summary')->assertUnauthorized();
    }
}
