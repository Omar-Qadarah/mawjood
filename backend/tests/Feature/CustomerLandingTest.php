<?php

namespace Tests\Feature;

use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\InsuranceCompany;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerLandingTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_medicine_gallery_and_photos_are_unavailable_outside_local_environment(): void
    {
        $this->get('/demo/medicines')->assertNotFound();
        $this->get('/demo/medicines/1/photos/package')->assertNotFound();
    }

    public function test_directory_returns_active_pharmacies_by_distance_or_selected_city(): void
    {
        $near = $this->pharmacy('Near', 'Amman', 31.95, PharmacyStatus::Active);
        $far = $this->pharmacy('Far', 'Irbid', 32.55, PharmacyStatus::Active);
        $this->pharmacy('Pending', 'Zarqa', 31.96, PharmacyStatus::Pending);
        $activeInsurer = InsuranceCompany::create(['name' => 'Accepted Cover', 'is_active' => true]);
        $inactiveInsurer = InsuranceCompany::create(['name' => 'Inactive Cover', 'is_active' => false]);
        $near->insuranceCompanies()->attach([$activeInsurer->id, $inactiveInsurer->id]);

        $this->postJson('/pharmacy-directory/search', ['latitude' => 31.95, 'longitude' => 35.91])
            ->assertOk()
            ->assertJsonPath('cities', ['Amman', 'Irbid'])
            ->assertJsonCount(2, 'pharmacies.data')
            ->assertJsonPath('pharmacies.data.0.id', $near->id)
            ->assertJsonPath('pharmacies.data.0.accepted_insurers', ['Accepted Cover'])
            ->assertJsonPath('pharmacies.data.1.id', $far->id);
        $this->postJson('/pharmacy-directory/search', ['city' => 'Irbid'])
            ->assertOk()->assertJsonCount(1, 'pharmacies.data')->assertJsonPath('pharmacies.data.0.id', $far->id);
        $this->postJson('/pharmacy-directory/search', ['latitude' => 31.95])
            ->assertUnprocessable()->assertJsonValidationErrors('longitude');
    }

    public function test_reservation_history_requires_a_customer_session(): void
    {
        $endpoint = '/api/v1/reservations';
        $this->getJson($endpoint)->assertUnauthorized();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->actingAs($admin, 'web')->getJson($endpoint)->assertForbidden();
    }

    public function test_reservation_history_only_returns_the_signed_in_customers_records(): void
    {
        $endpoint = '/api/v1/reservations';
        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $other = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $pharmacy = $this->pharmacy('Demo', 'Amman', 31.95, PharmacyStatus::Active);
        $pharmacy->update(['name_ar' => 'صيدلية تجريبية']);
        $this->reservation($customer, $pharmacy, 'OWNACTIVE1', ReservationStatus::Pending);
        $this->reservation($customer, $pharmacy, 'OWNPAST001', ReservationStatus::Completed);
        $this->reservation($other, $pharmacy, 'OTHACTIVE1', ReservationStatus::Confirmed);
        $this->reservation($other, $pharmacy, 'OTHPAST001', ReservationStatus::Cancelled);

        $this->actingAs($customer, 'web')->getJson($endpoint)
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.code', 'OWNACTIVE1')->assertJsonPath('data.0.receipt_url', null)
            ->assertJsonPath('data.0.pharmacy', 'Demo')->assertJsonPath('data.0.pharmacy_ar', 'صيدلية تجريبية');
        $receiptUrl = $this->getJson($endpoint.'?status=past')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.code', 'OWNPAST001')->json('data.0.receipt_url');
        $this->get($receiptUrl)->assertOk()->assertHeader('Content-Type', 'application/pdf');
    }

    private function pharmacy(string $name, string $city, float $latitude, PharmacyStatus $status): Pharmacy
    {
        $pharmacy = new Pharmacy([
            'name_en' => $name,
            'name_ar' => $name,
            'license_no' => 'DEMO-'.$name,
            'address' => $city,
            'city' => $city,
            'governorate' => $city,
            'latitude' => $latitude,
            'longitude' => 35.91,
        ]);
        $pharmacy->status = $status;
        $pharmacy->save();

        return $pharmacy;
    }

    private function reservation(User $customer, Pharmacy $pharmacy, string $code, ReservationStatus $status): void
    {
        Reservation::create([
            'user_id' => $customer->id,
            'pharmacy_id' => $pharmacy->id,
            'code' => $code,
            'status' => $status,
            'idempotency_key' => $code,
        ]);
    }
}
