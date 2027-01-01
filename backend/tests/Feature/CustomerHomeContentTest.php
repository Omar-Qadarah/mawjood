<?php

namespace Tests\Feature;

use App\Models\Governorate;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use App\Enums\PharmacyStatus;
use App\Enums\InventoryBatchStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use Database\Seeders\DemoMedicineSeeder;
use Database\Seeders\HomeContentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CustomerHomeContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_reads_configured_governorates_and_only_public_featured_medicines(): void
    {
        $this->seed([DemoMedicineSeeder::class, HomeContentSeeder::class]);
        $this->assertDatabaseCount('governorates', 12);
        $this->assertSame(0, Governorate::whereNotNull('photo_data')->count());
        $this->assertSame(12, Governorate::whereNotNull('photo_path')->whereNotNull('photo_credit')->whereNotNull('home_order')->count());

        $public = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $public->forceFill(['home_featured_order' => 1])->save();
        $hidden = Medicine::query()->whereKeyNot($public->id)->firstOrFail();
        $hidden->forceFill(['catalog_status' => 'hidden', 'home_featured_order' => 2])->save();

        $response = $this->getJson('/api/v1/customer/home')->assertOk()
            ->assertJsonCount(12, 'data.governorates')
            ->assertJsonFragment(['name_ar' => 'عمّان', 'photo_url' => '/api/v1/customer/governorates/Amman/photo'])
            ->assertJsonPath('data.medicines.0.id', $public->id)
            ->assertJsonPath('data.medicines.0.photo_url', null);
        $this->assertNotContains($hidden->id, array_column($response->json('data.medicines'), 'id'));
        $this->assertArrayNotHasKey('photo_path', $response->json('data.governorates.0'));
        $this->assertArrayNotHasKey('photo_data', $response->json('data.governorates.0'));
        $this->assertArrayNotHasKey('previous_sha256', $response->json('data.governorates.0.photo_credit'));
    }

    public function test_home_shelf_keeps_featured_packs_first_and_only_adds_public_stock_with_photos(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        [$extra, $featured, $hidden, $noPhoto, $unavailable] = Medicine::query()->orderBy('id')->limit(5)->get()->all();
        $featured->forceFill(['home_featured_order' => 1])->save();
        $hidden->forceFill(['catalog_status' => 'hidden'])->save();
        $noPhoto->forceFill(['package_photo_removed' => true])->save();
        $pharmacy = new Pharmacy(['name_en' => 'Shelf test', 'name_ar' => 'صيدلية التجربة', 'license_no' => 'SHELF-TEST',
            'governorate' => 'Amman', 'city' => 'Amman', 'address' => 'Test address', 'latitude' => 31.95, 'longitude' => 35.91]);
        $pharmacy->status = PharmacyStatus::Active;
        $pharmacy->save();
        foreach ([$extra, $hidden, $noPhoto, $unavailable] as $pack) {
            $pack->forceFill(['package_photo_path' => 'medicine-package-photos/test.jpg'])->save();
            $pharmacy->inventoryItems()->create(['medicine_id' => $pack->id, 'selling_price' => 2, 'is_listed' => true])
                ->batches()->create(['batch_no' => 'PACK-'.$pack->id, 'expiry_date' => today('Asia/Amman')->addMonth(),
                    'status' => InventoryBatchStatus::Active, 'quantity_on_hand' => $pack === $unavailable ? 0 : 3]);
        }
        $url = '/api/v1/customer/home';
        $this->getJson($url)->assertOk()->assertJsonCount(1, 'data.medicines');
        $this->getJson($url.'?shelf=1')->assertOk()->assertJsonCount(2, 'data.medicines')
            ->assertJsonPath('data.medicines.0.id', $featured->id)->assertJsonPath('data.medicines.1.id', $extra->id)
            ->assertJsonMissingPath('data.medicines.1.package_photo_path');
        $this->getJson($url.'?shelf=other')->assertUnprocessable();
    }

    public function test_public_directories_share_page_sizes_and_keep_remaining_results(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $catalog = '/api/v1/medicines/catalog';
        $pharmacies = '/pharmacy-directory/search';
        $options = [12, 24, 48, 96];

        $first = $this->getJson($catalog)->assertOk()->assertJsonCount(12, 'data')
            ->assertJsonPath('meta.per_page', 12)->assertJsonPath('meta.per_page_options', $options);
        $this->postJson($pharmacies)->assertOk()->assertJsonPath('pharmacies.per_page', 12)
            ->assertJsonPath('per_page_options', $options);
        $next = $this->getJson($catalog.'?page=2')->assertOk();
        $this->assertEmpty(array_intersect(array_column($first->json('data'), 'id'), array_column($next->json('data'), 'id')));
        $this->assertSame($first->json('meta.total'), 12 + count($next->json('data')));

        foreach ($options as $size) {
            $this->getJson($catalog.'?per_page='.$size)->assertOk()->assertJsonPath('meta.per_page', $size);
            $this->postJson($pharmacies, ['per_page' => $size])->assertOk()->assertJsonPath('pharmacies.per_page', $size);
        }
        $this->getJson($catalog.'?per_page=13')->assertUnprocessable();
        $this->postJson($pharmacies, ['per_page' => 13])->assertUnprocessable();
    }

    public function test_directory_keeps_late_packs_and_clamps_out_of_range_pages(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $url = '/api/v1/medicines/catalog?per_page=12';
        $before = $this->getJson($url)->assertOk();
        $first = Medicine::findOrFail($before->json('data.0.id'));
        $late = $first->replicate(['barcode', 'jfda_registration_no']);
        $late->forceFill(['pack_size' => 48])->save();
        foreach ($first->ingredients as $ingredient) {
            $late->ingredients()->create($ingredient->only(['active_ingredient_id', 'strength_value', 'strength_unit', 'per_value', 'per_unit']));
        }

        $page = $this->getJson($url)->assertOk()->assertJsonPath('meta.total', $before->json('meta.total'));
        $this->assertContains($late->id, array_column($page->json('data.0.packs'), 'id'));
        $last = $this->getJson($url.'&page='.$page->json('meta.last_page'))->assertOk();
        $this->getJson($url.'&page=99999')->assertOk()->assertExactJson($last->json());
        $this->getJson($url.'&page=2&search=missing-xyz-123')->assertOk()
            ->assertJsonCount(0, 'data')->assertJsonPath('meta.current_page', 1)->assertJsonPath('meta.total', 0);
    }

    public function test_governorate_photos_are_served_from_disk_and_revalidate(): void
    {
        $this->seed(HomeContentSeeder::class);
        $url = '/api/v1/customer/governorates/Amman/photo';
        $seeded = $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->assertSame(Storage::disk('local')->get(Governorate::findOrFail('Amman')->photo_path), file_get_contents($seeded->getFile()->getPathname()));
        $this->get($url, ['If-None-Match' => $seeded->headers->get('ETag')])->assertNotModified();
        $this->get('/api/v1/customer/governorates/Ajloun/photo')->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        $this->get('/api/v1/customer/governorates/Unknown/photo')->assertNotFound();

        $replacement = Governorate::findOrFail('Aqaba')->photo_path;
        Governorate::whereKey('Amman')->update(['photo_path' => $replacement]);
        $this->seed(HomeContentSeeder::class);
        $updated = $this->get($url, ['If-None-Match' => $seeded->headers->get('ETag')])->assertOk();
        $this->assertSame(Storage::disk('local')->get($replacement), file_get_contents($updated->getFile()->getPathname()));
        $record = Governorate::findOrFail('Amman');
        $record->forceFill(['photo_credit' => ['demo_only' => true]])->save();
        $this->get($url)->assertNotFound();
    }

    public function test_featured_package_photo_is_public_only_for_an_eligible_catalog_entry(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        Storage::fake('local');
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $this->get('/api/v1/medicines/catalog/'.$medicine->id.'/package-photo?preview=1')->assertNotFound();
        $path = 'medicine-package-photos/test.jpg';
        Storage::disk('local')->put($path, "\xff\xd8\xff\xe0");
        $medicine->forceFill(['home_featured_order' => 1, 'package_photo_path' => $path])->save();
        $url = '/api/v1/medicines/catalog/'.$medicine->id.'/package-photo?v='.substr(hash('sha256', $path), 0, 12);

        $this->getJson('/api/v1/customer/home')->assertOk()
            ->assertJsonPath('data.medicines.0.photo_url', $url)
            ->assertJsonMissingPath('data.medicines.0.package_photo_path');
        $this->getJson('/api/v1/medicines/catalog/'.$medicine->id)->assertOk()->assertJsonPath('data.photo_url', $url);
        $this->get($url)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $medicine->forceFill(['package_photo_removed' => true])->save();
        $this->get($url)->assertNotFound();
        $medicine->forceFill(['catalog_status' => 'hidden', 'package_photo_removed' => false])->save();
        $this->get($url)->assertNotFound();
    }

    public function test_medicine_details_expose_public_pack_variants_and_stock_for_the_exact_pack(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $first = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $second = $first->replicate(['barcode', 'jfda_registration_no']);
        $second->forceFill(['pack_size' => 48])->save();
        foreach ($first->ingredients as $ingredient) {
            $second->ingredients()->create($ingredient->only(['active_ingredient_id', 'strength_value', 'strength_unit', 'per_value', 'per_unit']));
        }
        $otherFormulation = $first->replicate(['barcode', 'jfda_registration_no']);
        $otherFormulation->forceFill(['pack_size' => 60])->save();

        $pharmacy = new Pharmacy(['name_en' => 'Pack test', 'name_ar' => 'صيدلية العبوات', 'license_no' => 'PACK-TEST',
            'governorate' => 'Amman', 'city' => 'Amman', 'address' => 'Test address', 'latitude' => 31.95, 'longitude' => 35.91]);
        $pharmacy->status = PharmacyStatus::Active;
        $pharmacy->save();
        $pharmacy->inventoryItems()->create(['medicine_id' => $second->id, 'selling_price' => 2, 'is_listed' => true])
            ->batches()->create(['batch_no' => 'PACK-48', 'expiry_date' => today('Asia/Amman')->addMonth(),
                'status' => InventoryBatchStatus::Active, 'quantity_on_hand' => 3]);

        $this->getJson('/api/v1/medicines/catalog/'.$first->id)->assertOk()
            ->assertJsonCount(2, 'data.packs')
            ->assertJsonPath('data.ingredients.0.name_en', 'Paracetamol')
            ->assertJsonPath('data.packs.0.id', $first->id)->assertJsonPath('data.packs.0.available', false)
            ->assertJsonPath('data.packs.1.id', $second->id)->assertJsonPath('data.packs.1.available', true)
            ->assertJsonPath('data.packs.1.pack_size', '48.000');
        $search = '/api/v1/medicines/search?group_by=pharmacy&in_stock=1&radius=all&medicine_id=';
        $this->getJson($search.$first->id)->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson($search.$second->id)->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $pharmacy->id)->assertJsonPath('data.0.listings.0.medicine.id', $second->id);
        $url = '/api/v1/medicines/related/'.$first->id;
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'data');
        $second->update(['name_en' => 'Another brand']);
        $this->getJson($url)->assertOk()->assertJsonPath('data.0.id', $second->id);
        $second->ingredients()->update(['per_value' => 1, 'per_unit' => 'tablet']);
        $this->getJson($url)->assertOk()->assertJsonPath('data.0.id', $second->id);
        $second->ingredients()->update(['per_value' => 2]);
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'data');
        $second->ingredients()->update(['per_value' => 1, 'strength_value' => 999]);
        $this->getJson($url)->assertOk()->assertJsonCount(0, 'data');
        $first->update(['catalog_status' => 'hidden']);
        $this->getJson($url)->assertNotFound();
    }

    public function test_verified_pickup_ratings_choose_active_pharmacies_by_score_then_count(): void
    {
        $this->seed(HomeContentSeeder::class);
        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $other = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $pharmacies = [];
        foreach (['First', 'Second', 'Pending', 'Unrated'] as $name) {
            $pharmacy = new Pharmacy(['name_en' => $name, 'name_ar' => $name, 'license_no' => 'RATING-'.$name,
                'governorate' => 'Amman', 'city' => 'Amman', 'address' => 'Test address', 'latitude' => 31.95, 'longitude' => 35.91]);
            $pharmacy->status = $name === 'Pending' ? PharmacyStatus::Pending : PharmacyStatus::Active;
            $pharmacy->save();
            $pharmacies[$name] = $pharmacy;
        }
        $reserve = fn (string $owner, Pharmacy $pharmacy, User $user, ReservationStatus $status = ReservationStatus::Completed) =>
            Reservation::create(['code' => str_pad($owner, 10, '0', STR_PAD_LEFT), 'idempotency_key' => $owner,
                'user_id' => $user->id, 'pharmacy_id' => $pharmacy->id, 'status' => $status]);
        $first = $reserve('1', $pharmacies['First'], $customer);
        $second = $reserve('2', $pharmacies['Second'], $customer);
        $secondMore = $reserve('3', $pharmacies['Second'], $customer);
        $incomplete = $reserve('4', $pharmacies['Unrated'], $customer, ReservationStatus::Confirmed);
        $reserve('5', $pharmacies['Pending'], $customer)->forceFill(['pharmacy_score' => 5])->save();
        $foreign = $reserve('6', $pharmacies['First'], $other);
        $url = fn (Reservation $reservation) => '/api/v1/reservations/'.$reservation->id.'/rating';
        $ammanGovernorate = Governorate::findOrFail('Amman');
        $ammanGovernorate->photoPharmacy()->associate($pharmacies['First']);
        $ammanGovernorate->forceFill(['photo_credit' => ['generated' => false]])->save();
        $currentAmman = fn () => collect($this->getJson('/api/v1/customer/home')->assertOk()->json('data.governorates'))
            ->firstWhere('id', 'Amman');
        $before = $currentAmman();
        $this->assertNull($before['pharmacy']['rating']);
        $this->assertSame($pharmacies['First']->id, $before['pharmacy']['id']);
        $this->assertSame('/api/v1/customer/governorates/Amman/photo', $before['photo_url']);

        $this->postJson($url($first), ['score' => 5])->assertUnauthorized();
        $this->actingAs($customer, 'web')->postJson($url($foreign), ['score' => 5])->assertNotFound();
        $this->postJson($url($incomplete), ['score' => 5])->assertConflict();
        $this->postJson($url($first), ['score' => 6])->assertUnprocessable();
        $comment = 'كانت خدمة الاستلام واضحة.';
        $this->postJson($url($first), ['score' => 4, 'comment' => str_repeat('أ', 501)])
            ->assertUnprocessable()->assertJsonValidationErrors('comment');
        $this->postJson($url($first), ['score' => 4, 'comment' => ' '.$comment.' '])->assertOk()
            ->assertJsonPath('data.pharmacy_score', 4)->assertJsonPath('data.pharmacy_review_comment', $comment);
        $this->postJson($url($first), ['score' => 1, 'comment' => 'A different comment'])->assertOk()
            ->assertJsonPath('data.pharmacy_score', 4)->assertJsonPath('data.pharmacy_review_comment', $comment);
        $this->getJson('/api/v1/reservations/'.$first->id)->assertOk()
            ->assertJsonPath('data.pharmacy_review_comment', $comment);
        $olderDate = now()->startOfSecond();
        $this->travelTo($olderDate);
        $this->postJson($url($secondMore), ['score' => 4, 'comment' => $comment])->assertOk();
        $latestDate = $olderDate->copy()->addMinute();
        $this->travelTo($latestDate);
        $this->postJson($url($second), ['score' => 4])->assertOk()->assertJsonPath('data.pharmacy_review_comment', null);
        $this->travel(1)->minutes();
        $this->postJson($url($secondMore), ['score' => 5, 'comment' => 'Unchanged on retry'])->assertOk()
            ->assertJsonPath('data.pharmacy_score', 4);
        $this->getJson('/api/v1/reservations/'.$secondMore->id)->assertOk()->assertJsonPath('data.pharmacy_score', 4);

        $profileUrl = '/pharmacies/'.$pharmacies['Second']->id;
        $publicReviews = $this->get($profileUrl)->assertOk()->viewData('profile')['reviews']->all();
        $this->assertSame([
            ['score' => 4, 'comment' => null, 'reviewedAt' => $latestDate->toISOString()],
            ['score' => 4, 'comment' => $comment, 'reviewedAt' => $olderDate->toISOString()],
        ], $publicReviews);
        $this->get('/pharmacies/'.$pharmacies['Pending']->id)->assertNotFound();

        $amman = $currentAmman();
        $this->assertSame($pharmacies['Second']->id, $amman['pharmacy']['id']);
        $this->assertSame(4, $amman['pharmacy']['rating']);
        $this->assertSame(2, $amman['pharmacy']['rating_count']);
        $this->assertNotSame($pharmacies['Pending']->id, $amman['pharmacy']['id']);
        $this->assertTrue($amman['photo_credit']['generated']);
        $this->assertSame('/api/v1/customer/governorates/Amman/photo?illustration=1', $amman['photo_url']);

        $photoBytes = Storage::disk('local')->get($ammanGovernorate->photo_path);
        Storage::fake('local');
        $approvedPath = 'pharmacy-review-photos/second-cover.jpg';
        Storage::disk('local')->put($approvedPath, $photoBytes);
        $pharmacies['Second']->forceFill(['cover_photo_path' => $approvedPath])->save();
        $this->assertSame($pharmacies['Second']->photoUrl('cover'), $currentAmman()['photo_url']);
        $this->get($pharmacies['Second']->photoUrl('cover'))->assertOk();

        $directory = '/pharmacy-directory/search?lang=en';
        $this->postJson($directory, ['governorate' => 'Amman', 'city' => 'Amman', 'sort' => 'rating', 'search' => 'Test address'])
            ->assertOk()
            ->assertJsonPath('governorates', ['Amman'])
            ->assertJsonPath('cities', ['Amman'])
            ->assertJsonPath('pharmacies.total', 3)
            ->assertJsonPath('pharmacies.data.0.id', $pharmacies['Second']->id)
            ->assertJsonPath('pharmacies.data.0.average_score', 4)
            ->assertJsonPath('pharmacies.data.0.rating_count', 2)
            ->assertJsonPath('pharmacies.data.0.cover_url', $pharmacies['Second']->photoUrl('cover'))
            ->assertJsonPath('pharmacies.data.1.id', $pharmacies['First']->id)
            ->assertJsonPath('pharmacies.data.2.id', $pharmacies['Unrated']->id)
            ->assertJsonPath('pharmacies.data.2.rating_count', 0);

        $now = now('Asia/Amman');
        $pharmacies['Second']->forceFill(['opening_hours' => [[
            'date' => $now->toDateString(), 'opens_at' => '00:00', 'closes_at' => '24:00',
        ]]])->save();
        $this->postJson($directory, ['open_now' => true])->assertOk()
            ->assertJsonPath('pharmacies.total', 1)
            ->assertJsonPath('pharmacies.data.0.id', $pharmacies['Second']->id)
            ->assertJsonPath('pharmacies.data.0.open_now', true);

        foreach (range(7, 15) as $legacy) {
            $reserve((string) $legacy, $pharmacies['Second'], $customer)->forceFill(['pharmacy_score' => 3])->save();
        }
        $firstPage = $this->get($profileUrl)->assertOk()->viewData('profile');
        $this->assertSame(11, $firstPage['ratingCount']);
        $this->assertSame(2, $firstPage['lastReviewPage']);
        $this->assertCount(10, $firstPage['reviews']);
        $secondPage = $this->get($profileUrl.'?reviews_page=2')->assertOk()->viewData('profile');
        $this->assertSame(2, $secondPage['reviewPage']);
        $this->assertSame([['score' => 3, 'comment' => null, 'reviewedAt' => null]], $secondPage['reviews']->all());
    }
}
