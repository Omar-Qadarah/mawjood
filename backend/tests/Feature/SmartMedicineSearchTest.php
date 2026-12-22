<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\Medicine;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class SmartMedicineSearchTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/api/v1/medicines/smart-search';

    public function test_smart_search_uses_catalog_availability_and_logs_only_metadata(): void
    {
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $query = 'Do you stock paracetmol tablets?';
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response($this->modelReply('Demo Paracetamol Tablets'))]);

        $this->actingAs($admin, 'web')->postJson(self::URL, ['search' => $query])->assertOk()
            ->assertJsonPath('suggested_term', 'Paracetamol')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonFragment(['name_en' => 'Demo Paracetamol Tablets'])
            ->assertJsonFragment(['available_quantity' => 72]);
        Http::assertSent(fn ($request) => $request['messages'][1]['content'] === $query
            && $request->url() === 'http://127.0.0.1:11434/api/chat'
            && $request['stream'] === false);
        $this->assertDatabaseHas('ai_requests', [
            'user_id' => $admin->id, 'feature' => 'smart_search', 'status' => 'ok',
            'prescription_id' => null, 'input_tokens' => 65, 'output_tokens' => 12, 'cost_usd' => null,
        ]);
        $this->assertDatabaseCount('ai_requests', 1);
    }

    public function test_arabic_alef_and_ta_marbuta_variants_return_the_catalog_spelling_and_stock(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $medicine->fill(['name_ar' => 'أمينة'])->save();
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply(null))
            ->push($this->modelReply('إمينه'))
            ->push($this->modelReply('Amina'))
            ->push($this->modelReply('أمينة'))]);

        foreach (['امينه', 'في آمينه', 'عندكم امينه', 'أمينة'] as $query) {
            $this->postJson(self::URL, ['search' => $query])->assertOk()
                ->assertJsonPath('suggested_term', 'أمينة')
                ->assertJsonPath('meta.total', 1)
                ->assertJsonPath('data.0.medicine.id', $medicine->id)
                ->assertJsonFragment(['name_ar' => 'أمينة']);
        }
    }

    public function test_arabic_capsule_suffix_with_final_ha_can_be_omitted(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole()
            ->fill(['name_ar' => 'امنه كبسوله'])->save();
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response($this->modelReply(null))]);

        $this->postJson(self::URL, ['search' => 'أمنة'])->assertOk()
            ->assertJsonPath('suggested_term', 'امنه');
    }

    public function test_arabic_brand_matches_an_oral_suspension_without_matching_a_longer_brand(): void
    {
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $medicine = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        $medicine->fill(['name_ar' => 'أدول معلق فموي'])->save();
        Medicine::whereKeyNot($medicine->id)->firstOrFail()->fill(['name_ar' => 'بانادول أقراص'])->save();
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response($this->modelReply('أدول'))]);

        foreach (['ادول', 'أدول', 'إدول'] as $search) {
            $this->postJson(self::URL, ['search' => $search])->assertOk()
                ->assertJsonPath('suggested_term', 'أدول')
                ->assertJsonPath('meta.total', 1)
                ->assertJsonPath('data.0.medicine.id', $medicine->id);
        }
    }

    public function test_smart_search_corrects_catalog_typos_in_english_and_arabic(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply('paracetmol'))
            ->push($this->modelReply('paraceta'))
            ->push($this->modelReply('بارسيتامول'))]);

        $this->postJson(self::URL, ['search' => 'paracetmol'])->assertOk()
            ->assertJsonPath('suggested_term', 'Paracetamol');
        $this->postJson(self::URL, ['search' => 'paraceta'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'بارسيتامول'])->assertOk()
            ->assertJsonPath('suggested_term', 'باراسيتامول');
    }

    public function test_smart_search_does_not_guess_between_equally_close_names(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $original = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        foreach (['Demovax', 'Demovex'] as $brand) {
            $medicine = $original->replicate(['barcode', 'jfda_registration_no']);
            $medicine->fill(['name_en' => $brand.' Tablet', 'brand_name' => $brand])->save();
        }

        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response($this->modelReply('Demovax'))]);

        $this->postJson(self::URL, ['search' => 'Demovix'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'dmvx'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'Demovex'])->assertOk()
            ->assertJsonPath('suggested_term', 'Demovex');
    }

    public function test_smart_search_matches_missing_arabic_alefs_in_a_catalog_name(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole()
            ->replicate(['barcode', 'jfda_registration_no'])
            ->fill(['name_en' => 'Panadol Tablet', 'name_ar' => 'بانادول أقراص', 'brand_name' => 'Panadol'])->save();
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response($this->modelReply(null))]);

        $this->postJson(self::URL, ['search' => 'بندول'])->assertOk()
            ->assertJsonPath('suggested_term', 'بانادول');
        $this->postJson(self::URL, ['search' => 'بنادول'])->assertOk()
            ->assertJsonPath('suggested_term', 'بانادول');
        $this->postJson(self::URL, ['search' => 'بدول'])->assertUnprocessable();
    }

    public function test_smart_search_resolves_missing_vowels_and_swapped_letters_against_the_catalog(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $original = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        foreach (['Panadol', 'Selvox'] as $brand) {
            $original->replicate(['barcode', 'jfda_registration_no'])
                ->fill(['name_en' => $brand.' Tablet', 'brand_name' => $brand])->save();
        }

        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply(null))
            ->push($this->modelReply('prctaml'))
            ->push($this->modelReply('Paracetamol'))
            ->push($this->modelReply('Slevox'))
            ->push($this->modelReply('Panadol'))]);

        $this->postJson(self::URL, ['search' => 'pndl'])->assertOk()
            ->assertJsonPath('suggested_term', 'Panadol');
        $this->postJson(self::URL, ['search' => 'prctaml'])->assertOk()
            ->assertJsonPath('suggested_term', 'Paracetamol');
        $this->postJson(self::URL, ['search' => 'Do you stock prctml tablets?'])->assertOk()
            ->assertJsonPath('suggested_term', 'Paracetamol');
        $this->postJson(self::URL, ['search' => 'Slevox'])->assertOk()
            ->assertJsonPath('suggested_term', 'Selvox');
        $this->postJson(self::URL, ['search' => 'pnd'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
    }

    public function test_smart_search_resolves_spacing_and_repeated_letters_without_guessing(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        $original = Medicine::where('name_en', 'Demo Paracetamol Tablets')->sole();
        foreach (['Panadol', 'Panadol Extra', 'Demovax', 'Demo Vax', 'Novera 50'] as $brand) {
            $original->replicate(['barcode', 'jfda_registration_no'])
                ->fill(['name_en' => $brand.' Tablet', 'brand_name' => $brand])->save();
        }

        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply(null))
            ->push($this->modelReply('Panadol'))
            ->push($this->modelReply(null))
            ->push($this->modelReply(null))
            ->push($this->modelReply('Panadol Extra'))
            ->push($this->modelReply('Demo Vax'))
            ->push($this->modelReply('Demovax'))
            ->push($this->modelReply('Novera 50'))
            ->push($this->modelReply('Panadol'))
            ->push($this->modelReply('Paracetamol'))]);

        foreach ([
            'panadolextra' => 'Panadol Extra',
            'Panad ol' => 'Panadol',
            'panaaadoool' => 'Panadol',
            'باراااسييتامول' => 'باراسيتامول',
            'Do you have panadolextra?' => 'Panadol Extra',
        ] as $query => $term) {
            $this->postJson(self::URL, ['search' => $query])->assertOk()->assertJsonPath('suggested_term', $term);
        }
        $this->postJson(self::URL, ['search' => 'de movax'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'Demo Vax'])->assertOk()
            ->assertJsonPath('suggested_term', 'Demo Vax');
        $this->postJson(self::URL, ['search' => 'Novera 500'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'Do you have Panadol and Demovax?'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'Paracetamol, please'])->assertOk()
            ->assertJsonPath('suggested_term', 'Paracetamol');
    }

    public function test_smart_search_retries_only_failed_calls_and_logs_the_model_that_replied(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply('باراسيتامول'))
            ->pushStatus(404)
            ->push($this->modelReply('باراسيتامول'))
            ->push(['message' => ['content' => []]])
            ->push($this->modelReply('باراسيتامول'))
            ->push($this->modelReply(null))]);

        $primary = 'mawjood-search:4b-lora';
        $fallback = 'qwen3-vl:4b-instruct';
        foreach ([$primary, $fallback, $fallback] as $model) {
            $this->postJson(self::URL, ['search' => 'باراسيتامول'])->assertOk()
                ->assertJsonPath('suggested_term', 'باراسيتامول');
            $this->assertSame($model, \Illuminate\Support\Facades\DB::table('ai_requests')->latest('id')->value('model'));
        }

        $this->postJson(self::URL, ['search' => 'عندي صداع'])->assertUnprocessable();
        $this->assertDatabaseCount('ai_requests', 4);
        $this->assertSame([$primary, $primary, $fallback, $primary, $fallback, $primary],
            Http::recorded()->map(fn ($call) => $call[0]['model'])->all());
    }

    public function test_duplicate_fallback_is_not_retried(): void
    {
        config(['services.ollama.smart_search_fallback_model' => config('services.ollama.smart_search_model')]);
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::failedConnection()]);

        $this->postJson(self::URL, ['search' => 'Paracetamol'])->assertStatus(502);
        Http::assertSentCount(1);
    }

    public function test_rejections_and_provider_failures_are_logged_without_provider_messages(): void
    {
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply(null))
            ->push(['error' => 'private sample content'], 500)
            ->push(['error' => 'private sample content'], 503)]);
        $this->postJson(self::URL)->assertUnprocessable()->assertJsonValidationErrors('search');
        Http::assertNothingSent();

        $this->postJson(self::URL, ['search' => 'What can I take for a headache?'])->assertUnprocessable()
            ->assertJsonPath('code', 'no_medicine_named');
        $this->postJson(self::URL, ['search' => 'Paracetamol'])->assertStatus(502)->assertDontSee('private sample content');
        Http::assertSentCount(3);
        foreach ([
            'invalid_input' => 'rejected',
            'no_medicine_named' => 'rejected',
            'provider_error' => 'failed',
        ] as $error => $status) {
            $this->assertDatabaseHas('ai_requests', [
                'feature' => 'smart_search', 'status' => $status, 'error_code' => $error, 'user_id' => null,
            ]);
        }
        $this->assertDatabaseCount('ai_requests', 3);
    }

    public function test_smart_search_rejects_symptoms_and_medicines_not_named_in_the_phrase(): void
    {
        $this->seed(DemoMedicineSeeder::class);
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::sequence()
            ->push($this->modelReply('Headache'))
            ->push($this->modelReply('Demo Paracetamol Tablets'))]);

        for ($attempt = 0; $attempt < 2; $attempt++) {
            $this->postJson(self::URL, ['search' => 'What can I take for a headache?'])
                ->assertUnprocessable()->assertJsonPath('code', 'no_medicine_named');
        }
    }

    public function test_throttled_requests_are_logged_without_calling_the_provider(): void
    {
        Http::preventStrayRequests();
        Http::fake(['http://127.0.0.1:11434/api/chat' => Http::response($this->modelReply(null))]);

        for ($request = 0; $request < 10; $request++) {
            $this->postJson(self::URL, ['search' => 'Headache'])->assertUnprocessable();
        }

        $this->postJson(self::URL, ['search' => 'Paracetamol'])->assertTooManyRequests();
        $this->assertDatabaseHas('ai_requests', ['feature' => 'smart_search', 'status' => 'rejected', 'error_code' => 'rate_limited']);
        $this->assertDatabaseCount('ai_requests', 11);
        Http::assertSentCount(10);
    }

    private function modelReply(?string $term): array
    {
        return [
            'done' => true,
            'done_reason' => 'stop',
            'message' => ['content' => json_encode(['term' => $term], JSON_THROW_ON_ERROR)],
            'prompt_eval_count' => 65,
            'eval_count' => 12,
        ];
    }
}
