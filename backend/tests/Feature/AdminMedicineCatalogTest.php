<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\ActiveIngredient;
use App\Models\Medicine;
use App\Models\User;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminMedicineCatalogTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/admin/medicines';

    public function test_admin_can_list_and_paginate_medicine_packages(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $this->actingAs($this->admin(), 'web');

        $compact = $this->getJson(self::ENDPOINT.'?view=table')->assertOk()
            ->assertJsonCount(10, 'data')->assertJsonMissingPath('meta.catalog_statuses')
            ->assertJsonMissingPath('data.0.official_price')
            ->assertJsonStructure(['data' => [['name_en', 'name_ar', 'pack_size', 'ingredients' => [['name_ar', 'strength_value', 'per_unit']]]]]);
        $first = $this->getJson(self::ENDPOINT)->assertOk()
            ->assertJsonCount(10, 'data')
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.total', 20)
            ->assertJsonStructure(['data' => [['ingredients' => [['name_en', 'strength_value', 'strength_unit']], 'official_price', 'currency']]]);
        $this->assertSame(array_column($first->json('data'), 'id'), array_column($compact->json('data'), 'id'));
        $second = $this->getJson(self::ENDPOINT.'?page=2')->assertOk()
            ->assertJsonCount(10, 'data')
            ->assertJsonPath('meta.current_page', 2);

        $this->getJson(self::ENDPOINT.'?per_page=5&page=2')->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('meta.per_page', 5)
            ->assertJsonPath('meta.current_page', 2);
        $this->getJson(self::ENDPOINT.'?per_page=101')->assertUnprocessable()
            ->assertJsonValidationErrors('per_page');

        $ids = array_merge(array_column($first->json('data'), 'id'), array_column($second->json('data'), 'id'));
        $this->assertCount(20, array_unique($ids));
    }

    public function test_admin_can_search_by_english_or_arabic_ingredient_name_and_barcode(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        ActiveIngredient::where('name_en', 'Caffeine')->sole()->update(['name_ar' => 'مكوّن اختباري']);
        Medicine::where('name_en', 'Mawjood Demo Package')->sole()->update(['barcode' => 'DEMO%_123']);
        $this->actingAs($this->admin(), 'web');

        foreach (['Caffeine', 'مكوّن اختباري', 'DEMO%_123'] as $search) {
            $this->getJson(self::ENDPOINT.'?'.http_build_query(['search' => $search]))->assertOk()
                ->assertJsonPath('meta.total', 1)
                ->assertJsonPath('data.0.name_en', 'Mawjood Demo Package');
        }

        $this->getJson(self::ENDPOINT.'?search='.rawurlencode('%'))->assertOk()->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name_en', 'Mawjood Demo Package');
        Medicine::where('name_en', 'Mawjood Demo Package')->update(['catalog_status' => 'archived']);
        $this->getJson(self::ENDPOINT.'?search=Caffeine&catalog_status=archived')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.catalog_status', 'archived')
            ->assertJsonPath('meta.catalog_statuses', ['active', 'archived']);
        $this->getJson(self::ENDPOINT.'?view=table&search=Caffeine&sort=name&page=2')->assertOk()
            ->assertJsonCount(0, 'data')->assertJsonPath('meta.total', 1)->assertJsonPath('meta.current_page', 2);
        $this->getJson(self::ENDPOINT.'?view=table&search=Caffeine&sort=name')->assertOk()
            ->assertJsonCount(2, 'data.0.ingredients')->assertJsonFragment(['name_en' => 'Caffeine']);
        $this->getJson(self::ENDPOINT.'?search=Caffeine&catalog_status=active')->assertOk()->assertJsonPath('meta.total', 0);

        ActiveIngredient::create(['name_en' => 'Unused Demo Ingredient']);
        $ingredients = '/api/v1/admin/active-ingredients';
        $this->getJson($ingredients.'?search=Unused&usage=unused')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson($ingredients.'?search=Unused&usage=used')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson($ingredients.'?search=Caffeine&usage=used')->assertOk()->assertJsonPath('meta.total', 1);
        $this->getJson(self::ENDPOINT.'?search='.str_repeat('x', 151))
            ->assertUnprocessable()->assertJsonValidationErrors('search');
    }

    public function test_admin_can_filter_by_visibility_and_dosage_form_across_pages(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $first = Medicine::where('name_en', 'Mawjood Demo Package')->sole();
        $second = Medicine::where('name_en', 'Demo Paracetamol Suspension')->sole();
        $first->update(['name_ar' => 'باء', 'catalog_status' => 'active', 'dosage_form' => 'chewable tablet']);
        $second->update(['name_ar' => 'ألف', 'catalog_status' => 'listed', 'dosage_form' => 'oral suspension']);
        $this->actingAs($this->admin(), 'web');

        $this->getJson(self::ENDPOINT.'?catalog_visibility=listed&form_group=tablet&search=Caffeine')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $first->id)->assertJsonMissingPath('data.0.package_photo_url');
        $this->getJson(self::ENDPOINT.'?catalog_visibility=listed&form_group=liquid&search=Demo+Paracetamol+Suspension')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $second->id);
        $this->getJson(self::ENDPOINT.'?catalog_visibility=unlisted')->assertOk()->assertJsonPath('meta.total', 0);
        $sorted = $this->getJson(self::ENDPOINT.'?sort=name_ar&direction=desc&per_page=100')->assertOk()->json('data');
        $ids = array_column($sorted, 'id');
        $this->assertLessThan(array_search($second->id, $ids, true), array_search($first->id, $ids, true));
        $this->getJson(self::ENDPOINT.'/'.$first->id)->assertOk()->assertJsonStructure(['data' => ['package_photo_url']]);

        $first->update(['catalog_status' => 'archived', 'dosage_form' => 'cream']);
        $this->getJson(self::ENDPOINT.'?catalog_visibility=unlisted&form_group=other')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $first->id);
        $this->getJson(self::ENDPOINT.'?form_group=invalid&catalog_visibility=invalid')->assertUnprocessable()
            ->assertJsonValidationErrors(['catalog_visibility', 'form_group']);
    }

    public function test_admin_can_view_package_and_exact_ingredient_strengths(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $package = Medicine::where('name_en', 'Mawjood Demo Package')->sole();
        $suspension = Medicine::where('name_en', 'Demo Paracetamol Suspension')->sole();
        $this->actingAs($this->admin(), 'web');

        $this->getJson(self::ENDPOINT.'/'.$package->id)->assertOk()
            ->assertJsonPath('data.pack_size', '12.000')
            ->assertJsonPath('data.catalog_status', 'active')
            ->assertJsonCount(2, 'data.ingredients')
            ->assertJsonPath('data.ingredients.0.name_en', 'Paracetamol')
            ->assertJsonPath('data.ingredients.0.strength_value', '500.0000')
            ->assertJsonPath('data.ingredients.1.name_en', 'Caffeine')
            ->assertJsonPath('data.ingredients.1.strength_value', '65.0000');

        $this->getJson(self::ENDPOINT.'/'.$suspension->id)->assertOk()
            ->assertJsonPath('data.ingredients.0.strength_value', '120.0000')
            ->assertJsonPath('data.ingredients.0.strength_unit', 'mg')
            ->assertJsonPath('data.ingredients.0.per_value', '5.0000')
            ->assertJsonPath('data.ingredients.0.per_unit', 'mL');

        $this->getJson(self::ENDPOINT.'/999999')->assertNotFound();
        $this->getJson(self::ENDPOINT.'/'.$package->id.'abc')->assertNotFound();
    }

    public function test_customers_cannot_access_catalog_endpoints(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $id = Medicine::query()->value('id');
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($customer, 'web')->getJson(self::ENDPOINT)->assertForbidden();
        $this->getJson(self::ENDPOINT.'/'.$id)->assertForbidden();
    }

    public function test_guest_cannot_list_medicines(): void
    {
        $this->getJson(self::ENDPOINT)->assertUnauthorized();
    }

    private function admin(): User
    {
        return User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
    }
}
