<?php

namespace App\Http\Resources\Api\V1\Pharmacy;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PharmacyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name_ar' => $this->name_ar,
            'name_en' => $this->name_en,
            'license_no' => $this->when($request->routeIs('api.v1.pharmacy-operations.pharmacies.*'), $this->license_no),
            'phone' => $this->phone,
            'email' => $this->email,
            $this->mergeWhen($request->routeIs('api.v1.pharmacy-operations.pharmacies.*'), fn () => [
                'cover_photo_url' => $this->photoUrl('cover'),
                'profile_photo_url' => $this->photoUrl('profile'),
            ]),
            'address' => $this->address,
            'city' => $this->city,
            'governorate' => $this->governorate,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'opening_hours' => $this->opening_hours,
            'status' => $this->status->value,
            'created_at' => $this->created_at,
        ];
    }
}
