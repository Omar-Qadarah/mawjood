<?php

namespace App\Actions\Pharmacy;

use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\InsuranceCompany;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

class DecideReviewRequestAction
{
    public function __construct(
        private ActivatePharmacyAction $activate,
        private RecordPharmacyActivityAction $activity,
    ) {}

    public function execute(ReviewRequest $review, User $admin, bool $approve, ?string $reason = null): ReviewRequest
    {
        abort_unless($admin->is_active && $admin->platform_role === PlatformRole::Admin, 403);

        try {
            return DB::transaction(function () use ($review, $admin, $approve, $reason): ReviewRequest {
                $review = ReviewRequest::query()->lockForUpdate()->findOrFail($review->id);
                abort_unless($review->status === ReviewRequest::PENDING, 409, 'A decision already exists for this request.');

                if ($approve) {
                    $this->apply($review, $admin);
                }

                $review->forceFill([
                    'status' => $approve ? ReviewRequest::APPROVED : ReviewRequest::REJECTED,
                    'pending_key' => null,
                    'decided_by' => $admin->id,
                    'decided_at' => now(),
                    'rejection_reason' => $approve ? null : $reason,
                ])->save();
                AuditLog::forceCreate([
                    'actor_id' => $admin->id,
                    'subject_type' => ReviewRequest::class,
                    'subject_id' => $review->id,
                    'action' => 'review_request.'.$review->status,
                    'old_values' => ['status' => ReviewRequest::PENDING],
                    'new_values' => [
                        'status' => $review->status, 'type' => $review->type,
                        'pharmacy_id' => $review->pharmacy_id, 'insurance_company_id' => $review->insurance_company_id,
                        'rejection_reason' => $review->rejection_reason,
                    ],
                    'created_at' => now(),
                ]);

                return $review;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'The proposed data conflicts with an existing record.');
        }
    }

    private function apply(ReviewRequest $review, User $admin): void
    {
        if ($review->type === ReviewRequest::INSURANCE) {
            $name = $review->proposed_data['name'];
            abort_if(InsuranceCompany::query()->where('name', $name)->exists(), 409, 'This insurance company already exists.');
            $company = InsuranceCompany::create(['name' => $name, 'is_active' => true]);
            $review->insurance_company_id = $company->id;
            AuditActivity::record($admin, $company, 'insurance_company.created', null, AuditActivity::snapshot($company->refresh()));

            return;
        }

        $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($review->pharmacy_id);
        $previous = AuditActivity::snapshot($pharmacy);
        $payload = $review->proposed_data;
        if ($review->type === ReviewRequest::UPDATE) {
            $current = PharmacyReviewData::snapshot($pharmacy);
            $changes = $review->changes();
            foreach ($changes as $field => $values) {
                abort_if($current[$field] !== $values['approved'], 409, 'An approved field changed after submission. Refresh before deciding.');
            }
            if (isset($changes['city']) || isset($changes['governorate'])) {
                abort_if($current['city'] !== $review->approved_data['city'] ||
                    $current['governorate'] !== $review->approved_data['governorate'], 409, 'The approved location changed after submission.');
            }
            $payload = array_intersect_key($payload, $changes);
        }

        $pharmacy->fill(array_intersect_key($payload, array_flip(PharmacyReviewData::FIELDS)))
            ->forceFill(array_intersect_key($payload, array_flip(PharmacyReviewData::PHOTOS)))->save();
        if (array_key_exists('insurer_ids', $payload)) {
            $ids = $payload['insurer_ids'];
            $active = InsuranceCompany::query()->whereKey($ids)->where('is_active', true)->orderBy('id')->lockForUpdate()->get();
            abort_unless($active->count() === count($ids), 409, 'An insurance company is no longer active.');
            $inactive = $pharmacy->insuranceCompanies()->where('insurance_companies.is_active', false)->pluck('insurance_companies.id')->all();
            $pharmacy->insuranceCompanies()->sync([...$inactive, ...$ids]);
        }

        if ($review->type === ReviewRequest::REGISTRATION) {
            $this->activate->execute($pharmacy, $admin);
        } else {
            $this->activity->execute($admin, $pharmacy, 'pharmacy.updated', $previous);
        }
    }
}
