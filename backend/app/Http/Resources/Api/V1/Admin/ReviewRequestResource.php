<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Actions\Pharmacy\PharmacyReviewData;
use App\Models\ReviewRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReviewRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $details = $this->relationLoaded('insuranceCompany');
        $photoFields = array_flip(PharmacyReviewData::PHOTOS);
        return [
            'id' => $this->id,
            'type' => $this->type,
            'status' => $this->status,
            'pharmacy' => $this->pharmacy->only(['id', 'name_ar', 'name_en']),
            'revision_of_id' => $this->revision_of_id,
            'submitted_by' => $this->submitted_by,
            'submitted_at' => $this->submitted_at?->toISOString(),
            'decided_by' => $this->decided_by,
            'decided_at' => $this->decided_at?->toISOString(),
            'rejection_reason' => $this->rejection_reason,
            $this->mergeWhen($details, fn () => [
                'submitted_by_name' => $this->submitter?->name,
                'approved_data' => $this->approved_data === null ? null : array_diff_key($this->approved_data, $photoFields),
                'proposed_data' => $this->proposedDetails(),
                'changed_fields' => (object) array_diff_key($this->resource->changes(), $photoFields),
                'current_approved_data' => $this->currentApprovedData(),
                'insurance_company_id' => $this->insurance_company_id,
                'resubmission' => $this->resubmission(),
            ]),
        ];
    }

    private function resubmission(): ?array
    {
        $first = $this->resource;
        $previous = null;
        while ($first->revision_of_id && $first->revision_of_id < $first->id) {
            $parent = ReviewRequest::query()
                ->where('pharmacy_id', $this->pharmacy_id)
                ->where('type', $this->type)
                ->find($first->revision_of_id);

            if (! $parent) {
                return null;
            }

            $previous ??= $parent;
            $first = $parent;
        }

        if (! $previous) {
            return null;
        }

        $before = $first->proposed_data;
        $after = $this->proposed_data;
        $photos = array_flip(PharmacyReviewData::PHOTOS);
        $changes = [];
        foreach (array_keys($before + $after) as $field) {
            $original = $before[$field] ?? null;
            $current = $after[$field] ?? null;
            if ($original === $current) {
                continue;
            }
            if (isset($photos[$field])) {
                $kind = str($field)->before('_')->toString();
                $changes[$kind.'_photo_url'] = [
                    'original' => $original ? route('api.v1.admin.review-requests.photos', [$first->id, $kind], false) : null,
                    'current' => $current ? route('api.v1.admin.review-requests.photos', [$this->id, $kind], false) : null,
                ];
                continue;
            }
            $changes[$field] = ['original' => $original, 'current' => $current];
        }

        return [
            'original_id' => $first->id,
            'previous_rejection_reason' => $previous->rejection_reason,
            'changes' => (object) $changes,
        ];
    }

    private function proposedDetails(): array
    {
        $details = array_diff_key($this->proposed_data, array_flip(PharmacyReviewData::PHOTOS));
        $changes = $this->resource->changes();
        foreach (['profile', 'cover'] as $kind) {
            $field = $kind.'_photo_path';
            if (isset($changes[$field])) {
                $details[$kind.'_photo_url'] = $changes[$field]['proposed']
                    ? route('api.v1.admin.review-requests.photos', [$this->id, $kind], false)
                    : null;
            }
        }

        return $details;
    }

    private function currentApprovedData(): ?array
    {
        if ($this->type === ReviewRequest::INSURANCE) {
            return $this->insuranceCompany?->only(['id', 'name', 'is_active']);
        }

        return $this->type === ReviewRequest::REGISTRATION && $this->status !== ReviewRequest::APPROVED
            ? null : array_diff_key(PharmacyReviewData::snapshot($this->pharmacy), array_flip(PharmacyReviewData::PHOTOS));
    }
}
