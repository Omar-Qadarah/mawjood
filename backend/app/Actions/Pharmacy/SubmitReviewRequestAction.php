<?php

namespace App\Actions\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Models\InsuranceCompany;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SubmitReviewRequestAction
{
    public function execute(
        User $owner,
        Pharmacy $pharmacy,
        string $type,
        array $data = [],
        ?ReviewRequest $previous = null,
    ): ReviewRequest {
        try {
            return DB::transaction(function () use ($owner, $pharmacy, $type, $data, $previous): ReviewRequest {
                $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
                abort_unless($pharmacy->memberships()->where('user_id', $owner->id)
                    ->where('role', MembershipRole::Owner->value)->where('is_active', true)->exists(), 403);

                if ($previous !== null) {
                    $previous = $pharmacy->reviewRequests()->where('type', $type)->lockForUpdate()->findOrFail($previous->id);
                    abort_unless($previous->status === ReviewRequest::REJECTED, 409, 'Only a rejected request can be revised.');
                    abort_if($previous->revision()->exists(), 409, 'This request already has a revision.');
                    $carried = array_intersect_key($previous->proposed_data, array_flip(PharmacyReviewData::PHOTOS));
                    if ($type === ReviewRequest::UPDATE) {
                        $carried = array_intersect_key($carried, $previous->changes());
                    }
                    $data += $carried;
                }

                $approved = null;
                if ($type === ReviewRequest::INSURANCE) {
                    $name = trim(preg_replace('/\s+/u', ' ', $data['name']));
                    abort_if(InsuranceCompany::query()->where('name', $name)->exists(), 409, 'This insurance company already exists.');
                    $key = 'insurance:'.hash('sha256', mb_strtolower($name));
                    $proposed = ['name' => $name];
                } elseif ($type === ReviewRequest::REGISTRATION) {
                    abort_unless($pharmacy->status === PharmacyStatus::Pending, 409, 'This pharmacy is no longer pending.');
                    $key = 'registration:'.$pharmacy->id;
                    $proposed = PharmacyReviewData::proposed($pharmacy, $data);
                } else {
                    abort_if($pharmacy->status === PharmacyStatus::Pending, 409, 'The pharmacy must be approved before requesting changes.');
                    $key = 'update:'.$pharmacy->id;
                    $approved = PharmacyReviewData::snapshot($pharmacy);
                    $proposed = PharmacyReviewData::proposed($pharmacy, $data);
                    if ($approved === $proposed) {
                        throw ValidationException::withMessages(['changes' => 'Submit at least one change.']);
                    }
                }

                if ($previous !== null && $proposed === $previous->proposed_data) {
                    throw ValidationException::withMessages(['changes' => 'Change at least one proposed field before resubmitting.']);
                }

                return ReviewRequest::forceCreate([
                    'revision_of_id' => $previous?->id,
                    'type' => $type,
                    'status' => ReviewRequest::PENDING,
                    'pharmacy_id' => $pharmacy->id,
                    'submitted_by' => $owner->id,
                    'pending_key' => $key,
                    'search_text' => mb_substr(implode(' ', [
                        $proposed['name_ar'] ?? $pharmacy->name_ar, $proposed['name_en'] ?? $pharmacy->name_en,
                        $proposed['license_no'] ?? $pharmacy->license_no, $proposed['name'] ?? '',
                    ]), 0, 600),
                    'approved_data' => $approved,
                    'proposed_data' => $proposed,
                    'submitted_at' => now(),
                ]);
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'An equivalent review request is already pending.');
        }
    }
}
