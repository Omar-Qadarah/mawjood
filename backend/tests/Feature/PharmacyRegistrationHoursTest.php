<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class PharmacyRegistrationHoursTest extends TestCase
{
    use RefreshDatabase;

    public function test_owner_submission_admin_approval_and_public_hours(): void
    {
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $hours = [
            ['day'=>'saturday','opens_at'=>'00:00','closes_at'=>'24:00'],
            ['day'=>'thursday','opens_at'=>'08:00','closes_at'=>'13:00'],
            ['day'=>'thursday','opens_at'=>'16:00','closes_at'=>'24:00'],
            ['day'=>'friday','opens_at'=>'00:00','closes_at'=>'02:00'],
        ];
        $created = $this->actingAs($owner,'sanctum')->postJson('/api/v1/pharmacies', [
            'name_ar'=>'صيدلية اختبار','name_en'=>'Hours Test Pharmacy','license_no'=>'HOURS-TEST',
            'address'=>'Test Address','city'=>'Amman','latitude'=>31.95,'longitude'=>35.93,'opening_hours'=>$hours,
        ])->assertCreated()->assertJsonPath('data.status','pending');
        $public = '/pharmacies/'.$created->json('data.id');
        $approve = '/api/v1/admin/review-requests/'.$created->json('review_request.id').'/approve';
        $visitor = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($visitor,'web')->get($public)->assertNotFound();
        $this->actingAs($owner,'sanctum')->postJson($approve)->assertForbidden();
        $this->actingAs($admin,'sanctum')->postJson($approve)->assertOk();
        $this->actingAs($visitor,'web')->get($public)->assertOk()
            ->assertViewHas('profile.openingHours', function ($actual) use ($hours) {
                $signature = fn ($slot) => implode('|', [$slot['day'], $slot['opens_at'], $slot['closes_at']]);
                $this->assertEqualsCanonicalizing(array_map($signature,$hours), array_map($signature,$actual));
                return true;
            });
    }
}
