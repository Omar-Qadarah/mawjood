<?php

namespace Tests\Feature;

use App\Actions\Pharmacy\DecideReviewRequestAction;
use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\InsuranceCompany;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\TestCase;

class ReviewRequestTest extends TestCase
{
    use RefreshDatabase;

    private const ADMIN = '/api/v1/admin/review-requests';
    private const OWNER = '/api/v1/pharmacy-operations';

    public function test_admin_can_paginate_both_decision_statuses_together_and_get_tab_counts(): void
    {
        $owner = $this->customer();
        $admin = $this->admin();
        $this->actingAs($owner, 'sanctum');
        $approved = $this->postJson('/api/v1/pharmacies', $this->pharmacyData('COUNT-APPROVED'))->assertCreated()->json('review_request.id');
        $rejected = $this->postJson('/api/v1/pharmacies', $this->pharmacyData('COUNT-REJECTED'))->assertCreated()->json('review_request.id');
        $this->postJson('/api/v1/pharmacies', $this->pharmacyData('COUNT-PENDING'))->assertCreated();

        $this->actingAs($admin, 'sanctum');
        $this->postJson(self::ADMIN.'/'.$approved.'/approve')->assertOk();
        $this->postJson(self::ADMIN.'/'.$rejected.'/reject', ['reason' => 'Check the licence.'])->assertOk();
        $this->getJson(self::ADMIN.'?status=decided&per_page=1&with_counts=1')
            ->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.id', $rejected)
            ->assertJsonPath('status_counts', ['pending' => 1, 'decided' => 2]);
        $this->getJson(self::ADMIN.'?status=decided&per_page=1&page=2')
            ->assertOk()->assertJsonPath('data.0.id', $approved)->assertJsonMissingPath('status_counts');
    }

    public function test_registration_is_reviewed_and_legacy_approval_records_one_decision(): void
    {
        $owner = $this->customer();
        $admin = $this->admin();
        $registration = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/pharmacies', $this->pharmacyData('NEW-01'))
            ->assertCreated()->assertJsonPath('data.status', 'pending');
        $id = $registration->json('data.id');
        $review = $registration->json('review_request.id');

        $this->postJson('/api/v1/pharmacies', $this->pharmacyData('NEW-01'))->assertUnprocessable();
        $this->getJson(self::ADMIN)->assertForbidden();
        $this->postJson(self::ADMIN.'/'.$review.'/approve')->assertForbidden();
        $this->assertFalse(Pharmacy::query()->searchable()->whereKey($id)->exists());

        $this->actingAs($admin, 'sanctum')->patchJson("/api/v1/admin/pharmacies/{$id}", ['status' => 'active'])->assertConflict();
        $this->getJson(self::ADMIN.'/'.$review)->assertOk()
            ->assertJsonPath('data.approved_data', null)
            ->assertJsonPath('data.current_approved_data', null)
            ->assertJsonPath('data.proposed_data.license_no', 'NEW-01');
        $this->postJson("/api/v1/admin/pharmacies/{$id}/approve")->assertNoContent();
        $this->postJson(self::ADMIN.'/'.$review.'/approve')->assertConflict();
        $this->postJson(self::ADMIN.'/'.$review.'/reject', ['reason' => 'Duplicate decision'])->assertConflict();
        $this->getJson(self::ADMIN.'/'.$review)->assertOk()->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.submitted_by_name', $owner->name)
            ->assertJsonPath('data.decided_by', $admin->id)->assertJsonPath('data.current_approved_data.license_no', 'NEW-01')
            ->assertJsonStructure(['data' => ['submitted_at', 'decided_at']]);
        $this->assertTrue(Pharmacy::query()->searchable()->whereKey($id)->exists());
        $this->assertSame(1, AuditLog::query()->where('subject_type', ReviewRequest::class)->where('subject_id', $review)->count());
    }

    public function test_registration_does_not_publish_photos_or_insurer_suggestions_before_approval(): void
    {
        Storage::fake('local');
        $owner = $this->customer();
        $admin = $this->admin();
        $payload = $this->pharmacyData('NEW-PHOTOS') + [
            'cover_photo' => UploadedFile::fake()->createWithContent('cover.png', file_get_contents(public_path('mawjood-tab.png'))),
            'insurance_suggestion' => 'Registration review insurer',
        ];
        $response = $this->actingAs($owner, 'sanctum')->post('/api/v1/pharmacies', $payload, ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.status', 'pending');
        $id = $response->json('data.id');
        $review = $response->json('review_request.id');
        $this->assertNull(Pharmacy::findOrFail($id)->cover_photo_path);
        $this->assertDatabaseMissing('insurance_companies', ['name' => 'Registration review insurer']);
        $this->getJson(self::OWNER.'/pharmacies/'.$id.'/review-requests?type=insurance_company')->assertOk()
            ->assertJsonPath('data.0.status', 'pending');
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$review.'/approve')->assertOk();
        $this->get('/pharmacies/'.$id.'/photos/cover')->assertOk();
        $this->assertDatabaseMissing('insurance_companies', ['name' => 'Registration review insurer']);
    }

    public function test_update_keeps_approved_fields_until_an_admin_approves_and_requires_a_rejection_reason(): void
    {
        $owner = $this->customer();
        $stranger = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $path = self::OWNER.'/pharmacies/'.$pharmacy->id;
        $this->actingAs($stranger, 'sanctum')->patchJson($path, ['address' => 'Wrong'])->assertForbidden();
        $this->actingAs($owner, 'sanctum')->patchJson($path, ['address' => 'Existing address'])->assertUnprocessable();
        $request = $this->patchJson($path, ['address' => 'Proposed address'])->assertCreated()
            ->assertJsonPath('data.type', ReviewRequest::UPDATE)->json('data.id');
        $this->patchJson($path, ['address' => 'Duplicate request'])->assertConflict();
        $this->getJson($path)->assertOk()->assertJsonPath('data.address', 'Existing address');
        $this->assertSame('Existing address', Pharmacy::query()->searchable()->findOrFail($pharmacy->id)->address);

        $this->actingAs($admin, 'sanctum')->getJson(self::ADMIN.'?status=pending&type=pharmacy_update&search=LICENSE-OWNED&per_page=1')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $request)->assertJsonPath('meta.per_page', 1);
        $this->getJson(self::ADMIN.'/'.$request)->assertOk()
            ->assertJsonPath('data.changed_fields.address.approved', 'Existing address')
            ->assertJsonPath('data.changed_fields.address.proposed', 'Proposed address');
        $this->postJson(self::ADMIN.'/'.$request.'/reject', ['reason' => '   '])->assertUnprocessable();
        $this->postJson(self::ADMIN.'/'.$request.'/reject', ['reason' => 'Address needs verification.'])->assertOk()
            ->assertJsonPath('data.status', 'rejected')->assertJsonPath('data.rejection_reason', 'Address needs verification.');
        $this->assertSame('Existing address', $pharmacy->fresh()->address);
        $this->assertDatabaseHas('audit_logs', ['subject_type' => ReviewRequest::class, 'subject_id' => $request, 'action' => 'review_request.rejected']);
        $this->actingAs($owner, 'sanctum')->getJson($path)->assertJsonMissingPath('data.rejection_reason');
        $this->getJson(self::ADMIN.'/'.$request)->assertForbidden();

        $second = $this->patchJson($path, ['address' => 'Verified address'])->assertCreated()->json('data.id');
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$second.'/approve')->assertOk()
            ->assertJsonPath('data.current_approved_data.address', 'Verified address');
        $this->assertSame('Verified address', $pharmacy->fresh()->address);
    }

    public function test_insurance_suggestion_and_pharmacy_linking_are_two_reviewed_steps(): void
    {
        $owner = $this->customer();
        $outsider = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $path = self::OWNER.'/insurance-company-suggestions';
        InsuranceCompany::create(['name' => 'Horizon', 'name_en' => 'Horizon', 'name_ar' => 'تأمين الأفق', 'is_active' => true]);
        $this->actingAs($owner, 'sanctum')->postJson($path, [
            'pharmacy_id' => $pharmacy->id, 'name' => 'تأمين الأفق',
        ])->assertConflict();

        $body = ['pharmacy_id' => $pharmacy->id, 'name' => 'Mawjood  Insurance'];
        $this->actingAs($outsider, 'sanctum')->postJson($path, $body)->assertForbidden();
        $id = $this->actingAs($owner, 'sanctum')->postJson($path, $body)->assertCreated()->json('data.id');
        $this->postJson($path, array_replace($body, ['name' => 'mawjood insurance']))->assertConflict();
        $this->assertDatabaseMissing('insurance_companies', ['name' => 'Mawjood Insurance']);

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$id.'/approve')->assertOk();
        $insurer = InsuranceCompany::query()->where('name', 'Mawjood Insurance')->sole();
        $this->assertFalse($pharmacy->insuranceCompanies()->whereKey($insurer->id)->exists());
        $this->actingAs($owner, 'sanctum')->postJson($path, $body)->assertConflict();
        $insurance = self::OWNER.'/pharmacies/'.$pharmacy->id.'/insurance';
        $update = $this->patchJson($insurance, ['insurer_ids' => [$insurer->id]])->assertCreated()->json('data.id');
        $this->getJson($insurance)->assertExactJson(['data' => []]);
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$update.'/approve')->assertOk();
        $this->assertTrue($pharmacy->acceptedInsurers()->whereKey($insurer->id)->exists());
    }

    public function test_approval_conflicts_leave_the_request_and_activity_unchanged(): void
    {
        $owner = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $review = $this->actingAs($owner, 'sanctum')->patchJson(self::OWNER.'/pharmacies/'.$pharmacy->id, ['address' => 'Proposal'])
            ->assertCreated()->json('data.id');
        $pharmacy->update(['address' => 'A newer approved address']);
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$review.'/approve')->assertConflict();
        $this->assertDatabaseHas('review_requests', ['id' => $review, 'status' => 'pending', 'decided_at' => null]);
        $this->assertDatabaseMissing('audit_logs', ['subject_type' => ReviewRequest::class, 'subject_id' => $review]);
        $this->assertSame('A newer approved address', $pharmacy->fresh()->address);
    }

    public function test_rejected_registration_stays_private_and_a_stale_decider_cannot_change_it(): void
    {
        $owner = $this->customer();
        $admin = $this->admin();
        $response = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/pharmacies', $this->pharmacyData('REJECT-01'))
            ->assertCreated();
        $id = $response->json('data.id');
        $review = ReviewRequest::findOrFail($response->json('review_request.id'));
        $stale = ReviewRequest::findOrFail($review->id);
        $this->actingAs($admin, 'sanctum')->getJson("/api/v1/admin/pharmacies/{$id}")->assertOk()
            ->assertJsonPath('data.registration_review.id', $review->id)
            ->assertJsonPath('data.registration_review.status', 'pending');
        $this->postJson(self::ADMIN.'/'.$review->id.'/reject', ['reason' => 'License unverified.'])
            ->assertOk()->assertJsonPath('data.rejection_reason', 'License unverified.');
        $this->getJson("/api/v1/admin/pharmacies/{$id}")->assertOk()
            ->assertJsonPath('data.registration_review.status', 'rejected')
            ->assertJsonPath('data.registration_review.rejection_reason', 'License unverified.');
        $this->getJson('/api/v1/admin/pharmacies?search=REJECT-01')->assertOk()
            ->assertJsonPath('data.0.registration_review.id', $review->id)
            ->assertJsonPath('data.0.registration_review.status', 'rejected');
        $this->postJson("/api/v1/admin/pharmacies/{$id}/approve")->assertConflict();

        try {
            app(DecideReviewRequestAction::class)->execute($stale, $admin, true);
            $this->fail('A stale decision must not be applied.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(409, $exception->getStatusCode());
        }

        $this->assertFalse(Pharmacy::query()->searchable()->whereKey($id)->exists());
        $this->assertSame(1, AuditLog::query()->where('subject_type', ReviewRequest::class)->where('subject_id', $review->id)->count());
    }

    public function test_owners_can_track_and_revise_only_requests_for_their_pharmacies(): void
    {
        $owner = $this->customer();
        $staff = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $other = Pharmacy::create($this->pharmacyData('OTHER-OWNER'));
        $staff->pharmacies()->attach($other->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        $staff->pharmacies()->attach($pharmacy->id, ['role' => MembershipRole::Staff->value, 'is_active' => true]);
        $details = self::OWNER.'/pharmacies/'.$pharmacy->id;
        $queue = $details.'/review-requests';

        $this->getJson($queue)->assertUnauthorized();
        $id = $this->actingAs($owner, 'sanctum')->patchJson($details, [
            'address' => 'First proposal', 'phone' => '0792223456',
        ])->assertCreated()->json('data.id');
        $this->getJson($queue.'?type=pharmacy_update&status=pending&per_page=1')->assertOk()
            ->assertJsonPath('data.0.id', $id)->assertJsonPath('meta.per_page', 1);
        $this->postJson($queue.'/'.$id.'/resubmit', ['address' => 'New address'])->assertConflict();

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$id.'/reject', ['reason' => 'Verify street number.'])
            ->assertOk();
        $this->actingAs($staff, 'sanctum')->getJson($queue)->assertForbidden();
        $this->getJson($queue.'/'.$id)->assertForbidden();
        $this->postJson($queue.'/'.$id.'/resubmit', ['address' => 'Other address'])->assertForbidden();
        $otherQueue = self::OWNER.'/pharmacies/'.$other->id.'/review-requests';
        $this->getJson($otherQueue.'/'.$id)->assertNotFound();
        $this->postJson($otherQueue.'/'.$id.'/resubmit', ['address' => 'Other address'])->assertNotFound();

        $this->actingAs($owner, 'sanctum')->getJson($queue.'/'.$id)->assertOk()
            ->assertJsonPath('data.status', 'rejected')->assertJsonPath('data.can_resubmit', true)
            ->assertJsonPath('data.rejection_reason', 'Verify street number.');
        $this->postJson($queue.'/'.$id.'/resubmit', [])->assertUnprocessable()->assertJsonValidationErrors('changes');
        $this->postJson($queue.'/'.$id.'/resubmit', ['address' => 'Corrected address', 'license_no' => 'WRONG'])
            ->assertUnprocessable()->assertJsonValidationErrors('license_no');

        $pharmacy->update(['name_en' => 'New Approved Name']);
        $this->getJson($queue.'/'.$id)->assertOk()
            ->assertJsonCount(2, 'data.revision_fields')
            ->assertJsonFragment(['revision_fields' => ['phone', 'address']])
            ->assertJsonPath('data.proposed_data.name_en', 'Mawjood Pharmacy');
        $revision = $this->postJson($queue.'/'.$id.'/resubmit', ['address' => 'Corrected address'])
            ->assertCreated()->assertJsonPath('data.revision_of_id', $id)->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.proposed_data.phone', '+962792223456')->json('data.id');
        $this->assertNotSame($id, $revision);
        $this->getJson($queue.'/'.$id)->assertOk()->assertJsonPath('data.next_revision_id', $revision)
            ->assertJsonPath('data.can_resubmit', false)->assertJsonPath('data.rejection_reason', 'Verify street number.');
        $this->postJson($queue.'/'.$id.'/resubmit', ['address' => 'Another revision'])->assertConflict();
        $this->getJson($details)->assertOk()->assertJsonPath('data.address', 'Existing address');

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$revision.'/approve')->assertOk()
            ->assertJsonPath('data.revision_of_id', $id)->assertJsonPath('data.current_approved_data.address', 'Corrected address')
            ->assertJsonPath('data.current_approved_data.name_en', 'New Approved Name');
        $this->assertDatabaseHas('review_requests', ['id' => $id, 'status' => 'rejected', 'rejection_reason' => 'Verify street number.']);
    }

    public function test_registration_revision_reuses_the_pharmacy_and_waits_for_approval(): void
    {
        $owner = $this->customer();
        $admin = $this->admin();
        $registration = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/pharmacies', $this->pharmacyData('LICENSE-OLD'))
            ->assertCreated();
        $pharmacy = $registration->json('data.id');
        $review = $registration->json('review_request.id');
        $queue = self::OWNER.'/pharmacies/'.$pharmacy.'/review-requests';
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$review.'/reject', ['reason' => 'Correct the license number.'])
            ->assertOk();

        $this->actingAs($owner, 'sanctum')->getJson($queue)->assertOk()->assertJsonPath('data.0.rejection_reason', 'Correct the license number.');
        $revision = $this->postJson($queue.'/'.$review.'/resubmit', ['license_no' => 'LICENSE-NEW', 'address' => 'Al Yasmeen Street, building 12'])
            ->assertCreated()->assertJsonPath('data.pharmacy_id', $pharmacy)->assertJsonPath('data.revision_of_id', $review)
            ->assertJsonPath('data.proposed_data.license_no', 'LICENSE-NEW')->json('data.id');
        $this->assertSame('LICENSE-OLD', Pharmacy::findOrFail($pharmacy)->license_no);
        $this->assertFalse(Pharmacy::query()->searchable()->whereKey($pharmacy)->exists());

        $newRequest = ReviewRequest::findOrFail($revision);
        ReviewRequest::whereKey($review)->update(['submitted_at' => $newRequest->submitted_at->copy()->addHours(3)]);
        $this->getJson($queue.'?type=pharmacy_registration&per_page=1')->assertOk()
            ->assertJsonPath('data.0.id', $revision)->assertJsonPath('data.0.status', 'pending');

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$revision.'/approve')
            ->assertOk()->assertJsonPath('data.status', 'approved');
        $this->getJson(self::ADMIN.'/'.$revision)->assertOk()->assertJsonPath('data.status', 'approved');
        $this->getJson(self::ADMIN.'/'.$review)->assertOk()->assertJsonPath('data.status', 'rejected');
        $this->assertSame('LICENSE-NEW', Pharmacy::query()->searchable()->findOrFail($pharmacy)->license_no);
        $this->patchJson('/api/v1/admin/pharmacies/'.$pharmacy, ['status' => 'active'])->assertOk();

        $this->actingAs($owner, 'sanctum')->getJson($queue.'?type=pharmacy_registration&per_page=1')->assertOk()
            ->assertJsonPath('data.0.id', $revision)->assertJsonPath('data.0.status', 'approved');
        $this->getJson(self::OWNER.'/pharmacies/'.$pharmacy)->assertOk()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.address', 'Al Yasmeen Street, building 12');
    }

    public function test_insurer_rejections_can_be_revised_more_than_once_with_a_complete_chain(): void
    {
        $owner = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $queue = self::OWNER.'/pharmacies/'.$pharmacy->id.'/review-requests';
        $first = $this->actingAs($owner, 'sanctum')->postJson(self::OWNER.'/insurance-company-suggestions', [
            'pharmacy_id' => $pharmacy->id, 'name' => 'First Insurance Name',
        ])->assertCreated()->json('data.id');

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$first.'/reject', ['reason' => 'Verify legal name.'])->assertOk();
        $second = $this->actingAs($owner, 'sanctum')->postJson($queue.'/'.$first.'/resubmit', ['name' => 'Second Insurance Name'])
            ->assertCreated()->assertJsonPath('data.revision_of_id', $first)->json('data.id');
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$second.'/reject', ['reason' => 'Provide full legal name.'])->assertOk();
        $third = $this->actingAs($owner, 'sanctum')->postJson($queue.'/'.$second.'/resubmit', ['name' => 'Final Insurance Name'])
            ->assertCreated()->assertJsonPath('data.revision_of_id', $second)->json('data.id');

        $this->getJson($queue.'?status=rejected')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.rejection_reason', 'Provide full legal name.')
            ->assertJsonPath('data.1.next_revision_id', $second);
        $this->actingAs($admin, 'sanctum')->getJson(self::ADMIN.'/'.$third)->assertOk()
            ->assertJsonPath('data.revision_of_id', $second)
            ->assertJsonPath('data.resubmission.original_id', $first)
            ->assertJsonPath('data.resubmission.previous_rejection_reason', 'Provide full legal name.')
            ->assertJsonPath('data.resubmission.changes.name.original', 'First Insurance Name')
            ->assertJsonPath('data.resubmission.changes.name.current', 'Final Insurance Name');
        $this->getJson(self::ADMIN.'/'.$first)->assertOk()->assertJsonPath('data.resubmission', null);
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$third.'/approve')->assertOk();
        $this->assertDatabaseHas('insurance_companies', ['name' => 'Final Insurance Name']);
        $this->assertDatabaseMissing('insurance_companies', ['name' => 'Second Insurance Name']);
        $this->assertFalse($pharmacy->insuranceCompanies()->exists());
    }


    public function test_resubmitted_updates_are_public_only_after_approval(): void
    {
        $this->withoutVite();
        $owner = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $oldAddress = 'شارع الياسمين، مبنى ٤';
        $newAddress = 'شارع الياسمين، مبنى ١٢';
        $pharmacy->update([
            'name_ar' => 'صيدلية الياسمين',
            'name_en' => 'Al Yasmeen Pharmacy',
            'address' => $oldAddress,
            'opening_hours' => [['day' => 'sunday', 'opens_at' => '09:00', 'closes_at' => '17:00']],
        ]);

        $details = self::OWNER.'/pharmacies/'.$pharmacy->id;
        $public = '/pharmacies/'.$pharmacy->id;
        $queue = $details.'/review-requests';

        $first = $this->actingAs($owner, 'sanctum')->patchJson($details, ['address' => 'شارع الياسمين'])
            ->assertCreated()->json('data.id');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.address', $oldAddress);
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$first.'/reject', ['reason' => 'يرجى إضافة رقم المبنى.'])
            ->assertOk();
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.address', $oldAddress);
        $revision = $this->actingAs($owner, 'sanctum')->postJson($queue.'/'.$first.'/resubmit', [
            'address' => $newAddress,
            'opening_hours' => [['day' => 'sunday', 'opens_at' => '10:00', 'closes_at' => '18:00']],
        ])->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');

        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.address', $oldAddress)
            ->assertViewHas('profile.openingHours.0.opens_at', '09:00');

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$revision.'/approve')->assertOk()
            ->assertJsonPath('data.status', 'approved')
            ->assertJsonPath('data.current_approved_data.address', $newAddress);

        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.address', $newAddress)
            ->assertViewHas('profile.openingHours.0.opens_at', '10:00');
        $this->actingAs($owner, 'sanctum')->getJson($queue.'/'.$revision)->assertOk()
            ->assertJsonPath('data.status', 'approved');
    }


    public function test_resubmitted_insurer_is_public_only_after_its_pharmacy_link_is_approved(): void
    {
        $this->withoutVite();
        $owner = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $pharmacy->update(['name_ar' => 'صيدلية الياسمين', 'name_en' => 'Al Yasmeen Pharmacy', 'governorate' => 'Amman']);
        $name = 'شركة الأمان للتأمين';
        $reason = 'يرجى إدخال الاسم القانوني الكامل لشركة التأمين.';
        $details = self::OWNER.'/pharmacies/'.$pharmacy->id;
        $queue = $details.'/review-requests';
        $public = '/pharmacies/'.$pharmacy->id;
        $catalog = '/api/v1/insurance-companies';

        $first = $this->actingAs($owner, 'sanctum')->postJson(self::OWNER.'/insurance-company-suggestions', [
            'pharmacy_id' => $pharmacy->id, 'name' => 'الأمان',
        ])->assertCreated()->json('data.id');

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$first.'/reject', ['reason' => '  '])->assertUnprocessable();
        $this->postJson(self::ADMIN.'/'.$first.'/reject', ['reason' => $reason])->assertOk();
        $this->actingAs($owner, 'sanctum')->getJson($queue.'/'.$first)->assertOk()
            ->assertJsonPath('data.rejection_reason', $reason)->assertJsonPath('data.can_resubmit', true);
        $second = $this->postJson($queue.'/'.$first.'/resubmit', ['name' => $name])
            ->assertCreated()->assertJsonPath('data.revision_of_id', $first)
            ->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->getJson($catalog)->assertOk()->assertJsonMissing(['name' => $name]);
        $this->actingAs($admin, 'sanctum')->getJson(self::ADMIN.'/'.$second)->assertOk()
            ->assertJsonPath('data.resubmission.previous_rejection_reason', $reason)
            ->assertJsonPath('data.resubmission.changes.name.current', $name);
        $this->postJson(self::ADMIN.'/'.$second.'/approve')->assertOk()->assertJsonPath('data.status', 'approved');

        $insurer = InsuranceCompany::query()->where('name', $name)->sole();
        $this->actingAs($owner, 'sanctum')->getJson($catalog)->assertOk()
            ->assertJsonFragment(['id' => $insurer->id, 'name' => $name]);
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => ! $names->contains($name));

        $wrongInsurer = InsuranceCompany::create(['name' => 'شركة المسار للتأمين', 'is_active' => true]);
        $link = $this->actingAs($owner, 'sanctum')->patchJson($details, ['insurer_ids' => [$wrongInsurer->id]])->assertCreated()->json('data.id');
        $this->getJson($details.'/insurance')->assertExactJson(['data' => []]);
        $linkReason = 'اختر شركة الأمان للتأمين المذكورة في عقد الصيدلية.';
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$link.'/reject', ['reason' => '  '])
            ->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->postJson(self::ADMIN.'/'.$link.'/reject', ['reason' => $linkReason])->assertOk()
            ->assertJsonPath('data.status', 'rejected');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => $names->isEmpty());

        $this->actingAs($owner, 'sanctum')->getJson($queue.'/'.$link)->assertOk()
            ->assertJsonPath('data.rejection_reason', $linkReason)
            ->assertJsonPath('data.proposed_data.insurer_ids', [$wrongInsurer->id])
            ->assertJsonPath('data.can_resubmit', true);
        $correctedLink = $this->postJson($queue.'/'.$link.'/resubmit', ['insurer_ids' => [$insurer->id]])
            ->assertCreated()->assertJsonPath('data.revision_of_id', $link)->assertJsonPath('data.status', 'pending');
        $correctedId = $correctedLink->json('data.id');
        $this->getJson($details.'/insurance')->assertExactJson(['data' => []]);
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => $names->isEmpty());

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$correctedId.'/approve')->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => $names->all() === [$name]);
        $this->actingAs($owner, 'sanctum')->getJson($details.'/insurance')->assertExactJson(['data' => [$insurer->id]]);
    }

    public function test_public_insurers_change_only_after_the_removal_request_is_approved(): void
    {
        $this->withoutVite();
        $owner = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $pharmacy->update(['name_ar' => 'صيدلية الياسمين', 'governorate' => 'Amman']);
        $remove = InsuranceCompany::create(['name' => 'شركة الأمان للتأمين', 'is_active' => true]);
        $keep = InsuranceCompany::create(['name' => 'شركة المسار للتأمين', 'is_active' => true]);
        $pharmacy->insuranceCompanies()->attach([$remove->id, $keep->id]);
        $details = self::OWNER.'/pharmacies/'.$pharmacy->id;
        $queue = $details.'/review-requests';
        $public = '/pharmacies/'.$pharmacy->id;
        $bothVisible = fn ($names) => $names->count() === 2 && $names->contains($remove->name) && $names->contains($keep->name);

        $first = $this->actingAs($owner, 'sanctum')->patchJson($details, ['insurer_ids' => []])
            ->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', $bothVisible);
        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$first.'/reject', ['reason' => 'أبقِ شركة المسار ضمن التأمين المقبول.'])
            ->assertOk()->assertJsonPath('data.status', 'rejected');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', $bothVisible);

        $this->actingAs($owner, 'sanctum')->getJson($queue.'/'.$first)->assertOk()
            ->assertJsonPath('data.can_resubmit', true)
            ->assertJsonPath('data.rejection_reason', 'أبقِ شركة المسار ضمن التأمين المقبول.');
        $revision = $this->postJson($queue.'/'.$first.'/resubmit', ['insurer_ids' => [$keep->id]])
            ->assertCreated()->assertJsonPath('data.revision_of_id', $first)
            ->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', $bothVisible);

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$revision.'/approve')->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => $names->all() === [$keep->name]);
        $this->assertDatabaseHas('insurance_companies', ['id' => $remove->id, 'is_active' => true]);
    }


    public function test_public_insurer_replacement_takes_effect_as_one_approved_request(): void
    {
        $this->withoutVite();
        $owner = $this->customer();
        $admin = $this->admin();
        $pharmacy = $this->ownedPharmacy($owner);
        $pharmacy->update(['name_ar' => 'صيدلية الياسمين', 'governorate' => 'Amman']);
        $old = InsuranceCompany::create(['name' => 'شركة الأمان للتأمين', 'is_active' => true]);
        $new = InsuranceCompany::create(['name' => 'شركة المسار للتأمين', 'is_active' => true]);
        $pharmacy->insuranceCompanies()->attach($old->id);
        $details = self::OWNER.'/pharmacies/'.$pharmacy->id;
        $public = '/pharmacies/'.$pharmacy->id;

        $this->actingAs($owner, 'sanctum')->getJson($details.'/insurance')->assertExactJson(['data' => [$old->id]]);
        $replacement = $this->patchJson($details, ['insurer_ids' => [$new->id]])->assertCreated()
            ->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->getJson($details.'/review-requests/'.$replacement)->assertOk()
            ->assertJsonPath('data.proposed_data.insurer_ids', [$new->id]);
        $this->getJson($details.'/insurance')->assertExactJson(['data' => [$old->id]]);
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => $names->all() === [$old->name]);

        $this->actingAs($admin, 'sanctum')->postJson(self::ADMIN.'/'.$replacement.'/approve')->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $this->actingAsGuest('web')->get($public)->assertOk()->assertViewHas('profile.insurers', fn ($names) => $names->all() === [$new->name]);
        $this->actingAs($owner, 'sanctum')->getJson($details.'/insurance')->assertExactJson(['data' => [$new->id]]);
    }


    private function pharmacyData(string $license): array
    {
        return [
            'name_ar' => 'صيدلية موجود', 'name_en' => 'Mawjood Pharmacy', 'license_no' => $license,
            'address' => 'Existing address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.93,
        ];
    }

    private function customer(): User
    {
        return User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
    }

    private function admin(): User
    {
        return User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
    }

    private function ownedPharmacy(User $owner): Pharmacy
    {
        $pharmacy = Pharmacy::create($this->pharmacyData('LICENSE-OWNED'));
        $pharmacy->forceFill(['status' => PharmacyStatus::Active])->save();
        $owner->pharmacies()->attach($pharmacy->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);

        return $pharmacy;
    }
}
