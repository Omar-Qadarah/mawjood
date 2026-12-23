<?php

namespace Tests\Feature;

use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use Illuminate\Support\Carbon;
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

    public function test_scoped_cards_reconcile_with_lists_across_amman_midnight(): void
    {
        $this->travelTo(Carbon::parse('2026-12-08 21:20:00', 'UTC'));
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $customer = User::factory()->create();
        $pharmacies = [];
        foreach (['Amman', 'Irbid'] as $region) {
            $pharmacies[$region] = Pharmacy::forceCreate([
                'name_ar' => 'صيدلية الاختبار', 'name_en' => "Test Pharmacy $region",
                'license_no' => "TEST-$region", 'address' => 'Test Street', 'city' => $region,
                'governorate' => $region, 'latitude' => 31.95, 'longitude' => 35.93,
                'status' => PharmacyStatus::Active, 'created_at' => '2026-12-08 21:00:00',
            ]);
            ReviewRequest::forceCreate([
                'pharmacy_id' => $pharmacies[$region]->id, 'submitted_by' => $customer->id,
                'status' => ReviewRequest::PENDING, 'type' => ReviewRequest::UPDATE,
                'submitted_at' => '2026-12-01 10:00:00', 'search_text' => 'Test Pharmacy',
                'proposed_data' => ['address' => 'New Street'],
            ]);
        }

        foreach ([
            ['CROSS', 'Amman', ReservationStatus::Completed, '2026-12-08 20:59:59', '2026-12-08 21:00:00', '0.375', 'JOD'],
            ['USD', 'Amman', ReservationStatus::Completed, '2026-12-08 21:00:03', '2026-12-08 21:15:00', '4.000', 'USD'],
            ['PENDING', 'Amman', ReservationStatus::Pending, '2026-12-08 21:10:00', '2026-12-08 21:10:00', '3.250', 'JOD'],
            ['IRBID', 'Irbid', ReservationStatus::Completed, '2026-12-08 21:02:00', '2026-12-08 21:12:00', '1.250', 'JOD'],
            ['BEFORE', 'Amman', ReservationStatus::Completed, '2026-12-08 20:55:00', '2026-12-08 20:59:59', '9.000', 'JOD'],
        ] as [$code, $region, $status, $created, $completed, $fee, $currency]) {
            Reservation::forceCreate([
                'code' => $code, 'idempotency_key' => $code, 'user_id' => $customer->id,
                'pharmacy_id' => $pharmacies[$region]->id, 'status' => $status,
                'created_at' => $created, 'status_changed_at' => $completed,
                'subtotal' => '20.000', 'service_fee' => $fee, 'pricing_currency' => $currency,
                'cost_of_goods' => $code === 'CROSS' ? '13.235' : null,
                'response_deadline' => $code === 'PENDING' ? '2026-12-08 22:20:00' : null,
            ]);
        }

        $this->actingAs($admin, 'web');
        $prefix = '/api/v1/admin/';
        $region = 'governorate=Amman';
        $window = 'from=2026-12-09&to=2026-12-09';
        $scoped = "$region&$window";
        $summary = $this->getJson($prefix."dashboard/summary?$scoped")->assertOk()
            ->assertJsonPath('scope.timezone', 'Asia/Amman')
            ->assertJsonPath('scope.governorate', 'Amman')
            ->assertJsonPath('scope.from', '2026-12-09')
            ->assertJsonPath('series.0.date', '2026-12-09')
            ->assertJsonPath('series.0.created_reservations', 2)
            ->assertJsonPath('series.0.completed_reservations', 2)
            ->assertJsonPath('metrics.service_fee_revenue', '0.375')
            ->assertJsonPath('series.0.service_fee_revenue', '0.375')
            ->assertJsonPath('series.0.sales', '20.000')
            ->assertJsonPath('series.0.gross_profit', '6.765')
            ->assertJsonPath('series.0.excluded_from_profit', 1)
            ->assertJsonMissingPath('series.0.cost_of_goods')
            ->assertJsonPath('regions.Amman.created_reservations', 2)
            ->assertJsonPath('regions.Irbid.created_reservations', 1)
            ->assertJsonPath('regions.Aqaba.created_reservations', 0)
            ->assertJsonPath('regions.Amman.service_fee_revenue', '0.375')
            ->assertJsonPath('regions.Irbid.service_fee_revenue', '1.250')
            ->assertJsonPath('booking_cohort', ['completed' => 1, 'other' => 1])
            ->assertJsonCount(1, 'review_queue');

        foreach ([
            'pending_review_requests' => "review-requests?status=pending&with_counts=1&$region",
            'active_pharmacies' => "pharmacies?status=active&$region",
            'new_pharmacies' => "pharmacies?$scoped",
            'created_reservations' => "reservations?$scoped",
            'completed_reservations' => "reservations?status=completed&date_basis=completed&$scoped",
            'reserving_customers' => "customers?view=bookers&$scoped",
            'upcoming_reservations' => "reservations?deadline=upcoming&$region",
        ] as $metric => $url) {
            $expected = in_array($metric, ['created_reservations', 'completed_reservations']) ? 2 : 1;
            $summary->assertJsonPath("metrics.$metric", $expected);
            $this->getJson($prefix.$url)->assertOk()->assertJsonPath('meta.total', $expected);
        }

        $this->getJson($prefix."review-requests?status=pending&with_counts=1&$region")
            ->assertJsonPath('status_counts.pending', 1);
        $this->getJson($prefix."reservations?date_basis=completed&has_service_fee=1&$scoped")
            ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.code', 'CROSS')
            ->assertJsonPath('data.0.service_fee', '0.375');
        $this->getJson($prefix."dashboard/summary?$window")
            ->assertOk()->assertJsonPath('metrics.reserving_customers', 1)
            ->assertJsonPath('metrics.service_fee_revenue', '1.625');
        $this->getJson($prefix.'dashboard/summary?from=2026-12-10&to=2026-12-09')->assertUnprocessable();

        Reservation::forceCreate([
            'code' => 'OLDER', 'idempotency_key' => 'OLDER', 'user_id' => $customer->id,
            'pharmacy_id' => $pharmacies['Amman']->id, 'status' => ReservationStatus::Completed,
            'created_at' => '2024-04-19 21:00:00', 'status_changed_at' => '2024-04-19 22:00:00',
            'subtotal' => '20.000', 'service_fee' => '1.125', 'pricing_currency' => 'JOD',
        ]);

        $allTime = $this->getJson($prefix."dashboard/summary?period=all&$region")->assertOk()
            ->assertJsonPath('scope.from', null)
            ->assertJsonPath('series.0.sales', '20.000')
            ->assertJsonPath('series.0.gross_profit', null)
            ->assertJsonPath('series.0.excluded_from_profit', 1)
            ->assertJsonPath('series.1.gross_profit', '0.000')
            ->assertJsonPath('scope.governorate', 'Amman')
            ->assertJsonPath('series_granularity', 'month')
            ->assertJsonPath('series.0.date', '2024-04-01')
            ->assertJsonPath('series.0.completed_reservations', 1)
            ->assertJsonPath('metrics.completed_reservations', 4)
            ->assertJsonPath('regions.Amman.completed_reservations', 4)
            ->assertJsonPath('metrics.service_fee_revenue', '10.500');
        $this->assertSame(4, array_sum(array_column($allTime->json('series'), 'completed_reservations')));

        $this->getJson($prefix."dashboard/summary?from=2026-11-10&to=2026-12-09&$region")->assertOk()
            ->assertJsonPath('series_granularity', 'day')
            ->assertJsonPath('metrics.completed_reservations', 3)
            ->assertJsonCount(30, 'series');
        $this->getJson($prefix.'dashboard/summary?period=all&from=2026-12-09')->assertUnprocessable();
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
