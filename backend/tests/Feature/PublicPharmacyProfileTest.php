<?php

namespace Tests\Feature;

use App\Enums\InventoryBatchStatus;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PublicPharmacyProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_contact_links_identify_each_pharmacy_and_only_active_profiles_are_public(): void
    {
        $this->withoutVite();
        $first = $this->pharmacy('Cedar', '(079) 123-4567');
        $first->update(['opening_hours' => [['day' => 'sunday', 'opens_at' => '09:00', 'closes_at' => '17:00']]]);
        $second = $this->pharmacy('Olive', '00962 6 5551234');
        $missing = $this->pharmacy('Valley', null);
        $invalid = $this->pharmacy('River', 'invalid');
        $suspended = $this->pharmacy('Hill', '+962781112223', PharmacyStatus::Suspended);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $a = $this->reserve($customer, $first, 'CONTACT001', ReservationStatus::Pending);
        $b = $this->reserve($customer, $second, 'CONTACT002', ReservationStatus::Confirmed);
        $b->update(['continued_from_reservation_id' => $a->id]);
        $this->reserve($customer, $missing, 'CONTACT003', ReservationStatus::Completed);
        $this->reserve($customer, $invalid, 'CONTACT004', ReservationStatus::Rejected);
        $this->reserve($customer, $suspended, 'CONTACT005', ReservationStatus::Expired);
        $this->reserve($other, $first, 'CONTACT006', ReservationStatus::Pending);

        $this->get('/pharmacies/'.$first->id)->assertOk()
            ->assertViewHas('profile.phone', '+962791234567')
            ->assertViewHas('profile.openingHours.0.opens_at', '09:00')
            ->assertDontSee('private-pharmacy@example.test');
        $this->get('/pharmacies/'.$second->id)->assertOk()->assertViewHas('profile.phone', '+96265551234');
        $this->get('/pharmacies/'.$suspended->id)->assertNotFound();
        $this->get('/pharmacies/'.($suspended->id + 1))->assertNotFound();
        $this->assertNull($this->get('/pharmacies/'.$invalid->id)->assertOk()->viewData('profile')['phone']);
        $this->assertNull($this->get('/pharmacies/'.$missing->id)->assertOk()->viewData('profile')['phone']);

        $this->actingAs($customer, 'web')->getJson('/api/v1/reservations')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.linked_reservations.0.pharmacy_contact_url', '/pharmacies/'.$first->id)
            ->assertJsonPath('data.0.linked_reservations.1.pharmacy_contact_url', '/pharmacies/'.$second->id)
            ->assertDontSee('+962791234567');
        $this->getJson('/api/v1/reservations?status=past')->assertOk()
            ->assertJsonPath('data.0.pharmacy_contact_url', null)
            ->assertJsonPath('data.1.pharmacy_contact_url', null)
            ->assertJsonPath('data.2.pharmacy_contact_url', null)
            ->assertDontSee('+962781112223');

        $first->update(['phone' => '+962781234567']);
        $this->get('/pharmacies/'.$first->id)->assertOk()->assertViewHas('profile.phone', '+962781234567');
    }

    public function test_public_medicine_cards_filter_and_paginate_only_live_listings_at_the_selected_pharmacy(): void
    {
        $site = $this->pharmacy('Catalog', '+962791234567');
        $other = $this->pharmacy('Other catalog', '+96265551234');
        $this->seed(DemoMedicineSeeder::class);
        $template = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();

        foreach (range(1, 13) as $index) {
            $medicine = $template->replicate();
            $medicine->forceFill([
                'name_en' => 'Fixture Medicine '.$index, 'barcode' => null, 'jfda_registration_no' => null,
                'dispensing_class' => $index === 13 ? 'prescription' : 'otc',
            ])->save();
            $site->inventoryItems()->create(['medicine_id' => $medicine->id, 'selling_price' => '2.000', 'is_listed' => true])
                ->batches()->create([
                    'batch_no' => 'CATALOG-'.$index, 'expiry_date' => today('Asia/Amman')->addMonth(),
                    'quantity_on_hand' => 2, 'status' => InventoryBatchStatus::Active,
                ]);
        }

        $site->inventoryItems()->create(['medicine_id' => $template->id, 'selling_price' => '2.000', 'is_listed' => true]);
        $other->inventoryItems()->create(['medicine_id' => $template->id, 'selling_price' => '2.000', 'is_listed' => true])
            ->batches()->create([
                'batch_no' => 'OTHER', 'expiry_date' => today('Asia/Amman')->addMonth(),
                'quantity_on_hand' => 2, 'status' => InventoryBatchStatus::Active,
            ]);
        $otherMedicine = Medicine::where('name_en', 'Demo Ibuprofen Tablets')->sole();
        $site->inventoryItems()->create(['medicine_id' => $otherMedicine->id, 'selling_price' => '2.000', 'is_listed' => false]);
        $other->inventoryItems()->create(['medicine_id' => $otherMedicine->id, 'selling_price' => '2.000', 'is_listed' => true]);

        $this->withoutVite();
        $profile = '/pharmacies/'.$site->id.'?medicine_id=';
        $selected = $this->get($profile.$medicine->id)->assertOk()->viewData('profile')['selectedMedicine'];
        $this->assertSame($medicine->id, $selected['id']);
        $this->assertSame(2, $selected['available_quantity']);
        $this->assertNull($this->get($profile.$otherMedicine->id)->assertOk()->viewData('profile')['selectedMedicine']);
        $this->assertNull($this->get($profile.$template->id)->assertOk()->viewData('profile')['selectedMedicine']['listing_id']);

        $url = '/api/v1/pharmacies/'.$site->id.'/medicines';
        $this->getJson($url)->assertOk()->assertJsonCount(12, 'data')
            ->assertJsonPath('meta.total', 13)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('data.0.pharmacy.id', $site->id);
        $this->getJson($url.'?page=2')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.medicine.name_en', 'Fixture Medicine 13');
        $this->getJson($url.'?dispensing=prescription&search=Fixture')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.medicine.dispensing_class', 'prescription');
        $this->getJson($url.'?dispensing=other&search=Fixture+Medicine+13')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($url.'?dispensing=invalid')->assertUnprocessable()->assertJsonValidationErrors('dispensing');

        $this->getJson($url.'?catalog=1')->assertOk()->assertJsonCount(12, 'data')
            ->assertJsonPath('meta.total', 14)
            ->assertJsonMissingPath('data.0.pharmacy');
        foreach (['priceAsc', 'priceDesc'] as $sort) {
            $this->getJson($url.'?catalog=1&sort='.$sort)->assertUnprocessable()->assertJsonValidationErrors('sort');
        }
        $this->getJson($url.'?catalog=1&page=2')->assertOk()->assertJsonCount(2, 'data');
        $this->getJson($url.'?catalog=1&search=Demo+Ibuprofen+Tablets')->assertOk()
            ->assertJsonCount(0, 'data')->assertJsonPath('meta.total', 0);
        $this->getJson('/api/v1/pharmacies/'.$other->id.'/medicines?catalog=1&search=Demo+Ibuprofen+Tablets')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $otherMedicine->id);
        $unavailable = $this->getJson($url.'?catalog=1&search=Demo+Paracetamol+Tablets')->assertOk()->json('data');
        $package = collect($unavailable)->firstWhere('id', $template->id);
        $this->assertNotNull($package);
        $this->assertNull($package['listing_id']);
        $this->getJson($url.'?catalog=1&search=Fixture+Medicine+13')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.listing_id', $site->inventoryItems()->whereHas('medicine',
                fn ($query) => $query->where('name_en', 'Fixture Medicine 13'))->sole()->id)
            ->assertJsonPath('data.0.selling_price', '2.000');

        $site->forceFill(['status' => PharmacyStatus::Suspended])->save();
        $this->getJson($url)->assertNotFound();
        $this->getJson($url.'?catalog=1')->assertNotFound();
    }

    public function test_public_catalog_resolves_current_draft_listings_without_crossing_pharmacies(): void
    {
        $site = $this->pharmacy('Selection shop', '+962791234567');
        $other = $this->pharmacy('Other selection shop', '+96265551234');
        $this->seed(DemoMedicineSeeder::class);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $price = ['medicine_id' => $medicine->id, 'selling_price' => '2.000', 'is_listed' => true];
        $item = $site->inventoryItems()->create($price);
        $otherItem = $other->inventoryItems()->create($price);
        foreach ([$item, $otherItem] as $listing) {
            $listing->batches()->create([
                'batch_no' => 'SELECTION', 'expiry_date' => today('Asia/Amman')->addMonth(),
                'quantity_on_hand' => 2, 'status' => InventoryBatchStatus::Active,
            ]);
        }

        $url = '/api/v1/pharmacies/'.$site->id.'/medicines';
        $this->getJson($url.'?listing='.$item->id)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $item->id)->assertJsonPath('data.0.pharmacy.id', $site->id)
            ->assertJsonPath('data.0.available_quantity', 2);
        $this->getJson($url.'?listing='.$otherItem->id)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($url.'?listing=invalid')->assertUnprocessable()->assertJsonValidationErrors('listing');

        $another = $site->inventoryItems()->create([
            ...$price, 'medicine_id' => Medicine::where('name_en', 'Demo Paracetamol Suspension')->sole()->id,
        ]);
        $another->batches()->create([
            'batch_no' => 'DRAFT', 'expiry_date' => today('Asia/Amman')->addMonth(),
            'quantity_on_hand' => 1, 'status' => InventoryBatchStatus::Active,
        ]);
        $draftQuery = '?'.http_build_query(['listing_ids' => [$item->id, $another->id, $otherItem->id]]);
        $this->getJson($url.$draftQuery)->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonFragment(['id' => $item->id, 'available_quantity' => 2])
            ->assertJsonFragment(['id' => $another->id, 'available_quantity' => 1]);
        $this->getJson($url.$draftQuery.'&listing='.$item->id)->assertUnprocessable()->assertJsonValidationErrors('listing_ids');
        $this->getJson($url.$draftQuery.'&catalog=1')->assertUnprocessable()->assertJsonValidationErrors('listing_ids');

        $item->batches()->update(['quantity_held' => 2]);
        $this->getJson($url.'?listing='.$item->id)->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($url.$draftQuery)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $another->id);
        $site->forceFill(['status' => PharmacyStatus::Suspended])->save();
        $this->getJson($url.'?listing='.$item->id)->assertNotFound();
    }

    public function test_owner_can_request_photo_changes_only_for_their_pharmacy(): void
    {
        $disk = Storage::fake('local');
        $site = $this->pharmacy('Photo shop', '+962791234567');
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($site->id, ['role' => 'owner', 'is_active' => true]);
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $ownerPath = '/api/v1/pharmacy-operations/pharmacies/'.$site->id;
        $url = $ownerPath.'/photos/';
        $adminPath = '/api/v1/admin/review-requests/';
        $public = '/pharmacies/'.$site->id.'/photos/';
        $upload = fn () => UploadedFile::fake()->createWithContent('pharmacy.png', file_get_contents(public_path('mawjood-tab.png')));

        $this->actingAs($other, 'web')->post($url.'cover', ['image' => $upload()], ['Accept' => 'application/json'])->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->post($url.'cover', [
            'image' => UploadedFile::fake()->createWithContent('not-image.png', 'not a photo'),
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('image');

        $id = $this->post($url.'cover', ['image' => $upload()], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->assertNull($site->fresh()->cover_photo_path);
        $this->get($public.'cover')->assertNotFound();
        $preview = $this->getJson($ownerPath.'/review-requests/'.$id)->assertOk()
            ->assertJsonMissingPath('data.proposed_data.cover_photo_path')->json('data.proposed_data.cover_photo_url');
        $this->get($preview)->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->get($preview)->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin, 'web')->get($adminPath.$id.'/photos/cover')->assertOk();
        $this->postJson($adminPath.$id.'/approve')->assertOk();
        $path = $site->fresh()->cover_photo_path;
        $disk->assertExists($path);
        $this->get($public.'cover')->assertOk();

        $this->app['auth']->forgetGuards();
        $second = $this->actingAs($owner, 'web')->post($ownerPath, [
            '_method' => 'PATCH', 'profile_photo' => $upload(), 'remove_cover_photo' => '1',
            'address' => 'New approved address', 'opening_hours' => '[]', 'insurer_ids' => '[]',
        ], ['Accept' => 'application/json', 'Content-Type' => 'multipart/form-data'])->assertCreated()->json('data.id');
        $this->assertSame($path, $site->fresh()->cover_photo_path);
        $this->assertNull($site->fresh()->profile_photo_path);
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin, 'web')->postJson($adminPath.$second.'/approve')->assertOk();
        $this->assertSame('New approved address', $site->fresh()->address);
        $this->get($public.'cover')->assertNotFound();

        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->get($public.'profile')->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->deleteJson($url.'profile')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->deleteJson($url.'profile')->assertCreated()
            ->assertJsonPath('data.status', 'pending');
        $this->app['auth']->forgetGuards();
        $this->actingAs($other, 'web')->get($public.'profile')->assertOk();
        $site->forceFill(['status' => PharmacyStatus::Suspended])->save();
        $this->get($public.'profile')->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->get($public.'profile')->assertOk();
    }

    private function pharmacy(string $name, ?string $phone, PharmacyStatus $status = PharmacyStatus::Active): Pharmacy
    {
        $pharmacy = Pharmacy::create([
            'name_en' => $name, 'name_ar' => 'صيدلية', 'license_no' => $name,
            'address' => 'Amman', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
            'phone' => $phone, 'email' => 'private-pharmacy@example.test',
        ]);
        $pharmacy->forceFill(['status' => $status])->save();

        return $pharmacy;
    }

    private function reserve(User $customer, Pharmacy $pharmacy, string $code, ReservationStatus $status): Reservation
    {
        return Reservation::create([
            'user_id' => $customer->id, 'pharmacy_id' => $pharmacy->id, 'code' => $code,
            'status' => $status, 'idempotency_key' => $code,
        ]);
    }
}
