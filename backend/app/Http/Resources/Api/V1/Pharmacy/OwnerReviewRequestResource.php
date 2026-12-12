<?php

namespace App\Http\Resources\Api\V1\Pharmacy;

use App\Actions\Pharmacy\PharmacyReviewData;
use App\Models\ReviewRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OwnerReviewRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $proposed = array_diff_key($this->proposed_data, array_flip(PharmacyReviewData::PHOTOS));
        foreach (['profile', 'cover'] as $kind) {
            $field = $kind.'_photo_path';
            if (array_key_exists($field, $this->proposed_data)) {
                $proposed[$kind.'_photo_url'] = $this->proposed_data[$field]
                    ? route('api.v1.pharmacy-operations.pharmacies.review-requests.photos', [$this->pharmacy_id, $this->id, $kind], false)
                    : null;
            }
        }

        return [
            'id' => $this->id,
            'pharmacy_id' => $this->pharmacy_id,
            'type' => $this->type,
            'status' => $this->status,
            'submitted_at' => $this->submitted_at?->toISOString(),
            'decided_at' => $this->decided_at?->toISOString(),
            'rejection_reason' => $this->rejection_reason,
            'revision_of_id' => $this->revision_of_id,
            'next_revision_id' => $this->revision?->id,
            'can_resubmit' => $this->status === ReviewRequest::REJECTED && $this->revision === null,
            'insurance_company_id' => $this->insurance_company_id,
            'proposed_data' => $proposed,
        ];
    }
}
