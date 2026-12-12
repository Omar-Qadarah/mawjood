<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ReadPrescriptionTest extends TestCase
{
    use RefreshDatabase;

    private const READ = '/api/v1/prescriptions/read';

    private const MATCHES = '/api/v1/prescriptions/matches';

    private const PROVIDER = 'http://127.0.0.1:11434/api/chat';

    private const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent';

    public function test_upload_requires_an_authenticated_customer_and_explicit_consent(): void
    {
        Http::preventStrayRequests();
        Http::fake();

        $this->postJson(self::READ)->assertUnauthorized();
        $this->actingAs($this->customer(), 'web')->postJson(self::READ)
            ->assertUnprocessable()->assertJsonValidationErrors(['image', 'consent']);
        $this->post(self::READ, [
            'image' => $this->photo(),
            'consent' => '0',
        ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('consent');
        Http::assertNothingSent();
        $this->assertDatabaseEmpty('ai_requests');
    }

    public function test_consented_photo_returns_only_candidates_and_logs_no_photo_or_extracted_text(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::PROVIDER => Http::response([
            'done' => true,
            'done_reason' => 'stop',
            'message' => ['content' => json_encode(['medicines' => [
                ['name' => 'Tab. Paracetamol', 'strength' => '500 mg', 'name_box' => [165, 120, 440, 178], 'strength_box' => [450, 122, 520, 179]],
                ['name' => 'Cetirizine', 'strength' => '1.0', 'name_box' => [300, 215, 400, 192], 'strength_box' => [450, 190, 510, 239]],
            ]], JSON_THROW_ON_ERROR)],
        ])]);

        $user = $this->customer();
        $this->actingAs($user, 'web')->post(self::READ, [
            'image' => $this->photo(),
            'consent' => '1',
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('data.0.name', 'Paracetamol')
            ->assertJsonPath('data.0.strength', '500 mg')
            ->assertJsonPath('data.0.regions.0', ['text' => 'Tab. Paracetamol', 'box' => [120, 165, 178, 440]])
            ->assertJsonPath('data.0.regions.1', ['text' => '500 mg', 'box' => [122, 450, 179, 520]])
            ->assertJsonPath('data.1.strength', null)
            ->assertJsonMissingPath('data.1.regions');

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request) => $request->url() === self::PROVIDER
            && $request['model'] === 'qwen3-vl:2b-instruct'
            && $request['stream'] === false
            && $request['messages'][1]['images'][0] === base64_encode($this->photo()->get()));
        $this->assertDatabaseHas('ai_requests', [
            'user_id' => $user->id, 'feature' => 'prescription_read', 'status' => 'ok', 'prescription_id' => null,
        ]);
        $this->assertDatabaseEmpty('prescriptions');
    }

    public function test_prescription_reader_keeps_readable_rows_when_other_ocr_fields_are_invalid(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::PROVIDER => Http::response([
            'done' => true,
            'done_reason' => 'stop',
            'message' => ['content' => json_encode(['medicines' => [
                ['name' => '???', 'strength' => '10 mg'],
                ['name' => 'Demo A', 'name_box' => 'unclear', 'extra' => 'ignored'],
                ['name' => 'Demo B', 'strength' => ['10 mg']],
                ['name' => 'Demo C', 'strength' => '20 mg', 'strength_box' => [10, 20, 30, 40]],
            ]], JSON_THROW_ON_ERROR)],
        ])]);

        $this->actingAs($this->customer(), 'web')->post(self::READ, [
            'image' => $this->photo(), 'consent' => '1', 'provider' => 'ollama',
        ], ['Accept' => 'application/json'])->assertOk()->assertExactJson(['data' => [
            ['name' => 'Demo A', 'strength' => null],
            ['name' => 'Demo B', 'strength' => null],
            ['name' => 'Demo C', 'strength' => '20 mg', 'regions' => [['text' => '20 mg', 'box' => [20, 10, 40, 30]]]],
        ]]);
    }

    public function test_prescription_reader_does_not_display_treatment_duration_as_strength(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::PROVIDER => Http::response([
            'done' => true,
            'done_reason' => 'stop',
            'message' => ['content' => json_encode(['medicines' => [
                ['name' => 'Demo A', 'strength' => '30 days'],
                ['name' => 'Demo B', 'strength' => '٣٠ يومًا'],
                ['name' => 'Demo C', 'strength' => '75 mcg'],
                ['name' => 'Demo D', 'strength' => '250 mg/5 mL'],
                ['name' => 'Demo E', 'strength' => '10 mg - 30 days'],
                ['name' => 'Demo F', 'strength' => 'Fever since 3 days'],
                ['name' => 'Demo G', 'strength' => 'Demo G 5mg'],
                ['name' => 'Demo H', 'strength' => '400 mg/5 mL, 57 mg/5 mL'],
                ['name' => 'Demo I', 'strength' => '500 mg tablets'],
                ['name' => 'Demo J', 'strength' => '٥٠٠ ملغ أقراص'],
                ['name' => 'Demo K', 'strength' => '2 tablets'],
                ['name' => 'Demo L', 'strength' => '5 mg per tablet'],
            ]], JSON_THROW_ON_ERROR)],
        ])]);

        $this->actingAs($this->customer(), 'web')->post(self::READ, [
            'image' => $this->photo(), 'consent' => '1', 'provider' => 'ollama',
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('data.0.strength', null)->assertJsonPath('data.1.strength', null)
            ->assertJsonPath('data.2.strength', '75 mcg')->assertJsonPath('data.3.strength', '250 mg/5 mL')
            ->assertJsonPath('data.4.strength', '10 mg')->assertJsonPath('data.5.strength', null)
            ->assertJsonPath('data.6.strength', null)->assertJsonPath('data.7.strength', '400 mg/5 mL, 57 mg/5 mL')
            ->assertJsonPath('data.8.strength', '500 mg')->assertJsonPath('data.9.strength', '٥٠٠ ملغ')
            ->assertJsonPath('data.10.strength', null)->assertJsonPath('data.11.strength', '5 mg per tablet');
    }

    public function test_missing_local_model_returns_a_fallback_message(): void
    {
        Http::preventStrayRequests();
        Http::fake([self::PROVIDER => Http::response(['error' => 'model missing'], 404)]);

        $this->actingAs($this->customer(), 'web')->post(self::READ, [
            'image' => $this->photo(),
            'consent' => '1',
        ], ['Accept' => 'application/json'])->assertServiceUnavailable();
        Http::assertSentCount(1);
        $this->assertDatabaseHas('ai_requests', ['feature' => 'prescription_read', 'status' => 'failed']);
    }

    public function test_reviewed_stock_search_filters_by_strength_when_provided(): void
    {
        Http::preventStrayRequests();
        Http::fake();
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);

        $this->actingAs($this->customer(), 'web')->postJson(self::MATCHES, ['search' => 'Paracetamol'])
            ->assertOk()->assertJsonCount(2, 'data');
        $this->postJson(self::MATCHES, ['search' => 'Paracetamol', 'strength' => '500 MG'])
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.medicine.name_en', 'Demo Paracetamol Tablets');
        $this->postJson(self::MATCHES, ['search' => 'أقراص باراسيتامول تجريبية', 'strength' => '٥٠٠ ملغ'])
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.medicine.name_en', 'Demo Paracetamol Tablets');
        $this->postJson(self::MATCHES, ['search' => 'Paracetamol', 'strength' => '900 mg'])
            ->assertOk()->assertJsonCount(0, 'data');
        $this->postJson(self::MATCHES, ['search' => 'Paracetamol', 'strength' => '120 mg/5 mL'])
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.medicine.name_en', 'Demo Paracetamol Suspension');
        Http::assertNothingSent();
    }

    public function test_gemini_requires_separate_photo_sharing_consent(): void
    {
        config(['services.gemini.key' => 'test-key']);
        Http::preventStrayRequests();
        Http::fake();

        $this->actingAs($this->customer(), 'web');
        foreach ([[], ['gemini_consent' => '0']] as $permission) {
            $this->post(self::READ, $permission + [
                'image' => $this->photo(), 'provider' => 'gemini', 'consent' => '1',
            ], ['Accept' => 'application/json'])->assertUnprocessable()->assertJsonValidationErrors('gemini_consent');
        }

        Http::assertNothingSent();
        $this->assertDatabaseEmpty('ai_requests');
    }

    public function test_gemini_sends_only_the_consented_photo_and_returns_reviewable_fields(): void
    {
        config(['services.gemini.key' => 'test-key']);
        Http::preventStrayRequests();
        Http::fake([self::GEMINI => Http::response([
            'candidates' => [[
                'finishReason' => 'STOP',
                'content' => ['parts' => [['text' => '{"medicines":[{"name":"باراسيتامول","strength":"٥٠٠ ملغ","name_box":[120,180,165,410],"strength_box":null}]}']]],
            ]],
            'usageMetadata' => ['promptTokenCount' => 42, 'candidatesTokenCount' => 12],
        ])]);

        $this->actingAs($this->customer(), 'web')->post(self::READ, [
            'image' => $this->photo(), 'provider' => 'gemini', 'consent' => '1', 'gemini_consent' => '1',
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('data.0.name', 'باراسيتامول')->assertJsonPath('data.0.strength', '٥٠٠ ملغ')
            ->assertJsonPath('data.0.regions.0', ['text' => 'باراسيتامول', 'box' => [120, 180, 165, 410]]);

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request) => $request->url() === self::GEMINI
            && $request->hasHeader('x-goog-api-key', 'test-key')
            && $request['contents'][0]['parts'][1]['inlineData']['data'] === base64_encode($this->photo()->get()));
        $this->assertDatabaseHas('ai_requests', [
            'model' => 'gemini-3.1-flash-lite', 'status' => 'ok', 'input_tokens' => 42,
        ]);
        $this->assertDatabaseEmpty('prescriptions');
    }

    public function test_gemini_failure_allows_a_separate_local_fallback_request(): void
    {
        config(['services.gemini.key' => 'test-key']);
        Http::preventStrayRequests();
        Http::fake([
            self::GEMINI => Http::response(['error' => ['message' => 'Private provider details']], 429),
            self::PROVIDER => Http::response([
                'done' => true, 'done_reason' => 'stop',
                'message' => ['content' => '{"medicines":[]}'],
            ]),
        ]);

        $this->actingAs($this->customer(), 'web')->post(self::READ, [
            'image' => $this->photo(), 'provider' => 'gemini', 'consent' => '1', 'gemini_consent' => '1',
        ], ['Accept' => 'application/json'])->assertStatus(502)->assertJsonPath(
            'message', 'Google Gemini is unavailable. Try local Ollama or search by medicine name.',
        );
        Http::assertSentCount(1);
        $this->post(self::READ, [
            'image' => $this->photo(), 'provider' => 'ollama', 'consent' => '1',
        ], ['Accept' => 'application/json'])->assertOk();
        Http::assertSentCount(2);
    }

    private function customer(): User
    {
        return User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
    }

    private function photo(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('sample.png', base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII='
        ));
    }
}
