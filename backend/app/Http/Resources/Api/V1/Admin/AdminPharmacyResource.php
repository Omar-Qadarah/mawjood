<?php

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AdminPharmacyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'license_no' => $this->license_no,
            'phone' => $this->phone,
            'email' => $this->email,
            'address' => $this->address,
            'governorate' => $this->governorate,
            'city' => $this->city,
            'latitude' => (float) $this->latitude,
            'longitude' => (float) $this->longitude,
            'opening_hours' => $this->opening_hours,
            'status' => $this->status->value,
            'registration_review' => $this->whenLoaded('latestRegistrationReview', fn ($review) => [
                'id' => $review->id,
                'status' => $review->status,
                'decided_at' => $review->decided_at,
                'rejection_reason' => $review->rejection_reason,
            ]),
            'memberships_count' => $this->whenCounted('memberships'),
            'memberships' => $this->whenLoaded('memberships', fn () => $this->memberships->map(fn ($membership) => [
                'name' => $membership->user->name,
                'role' => $membership->role->value,
                'is_active' => $membership->is_active,
            ])),
            $this->mergeWhen($this->relationLoaded('acceptedInsurers'), fn () => [
                'insurance_companies' => $this->acceptedInsurers->map->only(['id', 'name', 'name_ar', 'name_en']),
                'profile_photo_url' => $this->adminPhotoUrl('profile'),
                'cover_photo_url' => $this->adminPhotoUrl('cover'),
            ]),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }

    private function adminPhotoUrl(string $photo): ?string
    {
        if (! $this->photoPath($photo)) {
            return null;
        }

        return route('api.v1.admin.pharmacies.photos', [$this->id, $photo], absolute: false);
    }
}
