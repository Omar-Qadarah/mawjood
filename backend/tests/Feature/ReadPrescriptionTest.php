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

    public function test_upload_requires_an_authenticated_customer_and_explicit_consent(): void
    {
        Http::preventStrayRequests();
        Http::fake();

        $this->postJson(self::READ)->assertUnauthorized();
        $this->actingAs($this->customer(), 'web')->post(self::READ, [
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
            'message' => ['content' => '{"medicines":[{"name":"Paracetamol","strength":"500 mg"},{"name":"Cetirizine","strength":"1.0"}]}'],
        ])]);

        $user = $this->customer();
        $this->actingAs($user, 'web')->post(self::READ, [
            'image' => $this->photo(),
            'consent' => '1',
        ], ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('data.0.name', 'Paracetamol')
            ->assertJsonPath('data.0.strength', '500 mg')
            ->assertJsonPath('data.1.strength', null);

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

    public function test_reviewed_stock_search_requires_and_matches_the_selected_strength(): void
    {
        Http::preventStrayRequests();
        Http::fake();
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);

        $this->actingAs($this->customer(), 'web')->postJson(self::MATCHES, ['search' => 'Paracetamol'])
            ->assertUnprocessable()->assertJsonValidationErrors('strength');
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
