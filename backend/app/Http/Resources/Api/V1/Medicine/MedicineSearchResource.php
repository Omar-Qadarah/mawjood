<?php

namespace App\Http\Resources\Api\V1\Medicine;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MedicineSearchResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'medicine' => [
                'id' => $this->medicine->id,
                'name_en' => $this->medicine->name_en,
                'name_ar' => $this->medicine->name_ar,
                'strength_text' => $this->medicine->strength_text,
                'dosage_form' => $this->medicine->dosage_form,
                'dispensing_class' => $this->medicine->dispensing_class,
                'pack_size' => $this->medicine->pack_size,
                'pack_unit' => $this->medicine->pack_unit,
                'photo_url' => $this->medicine->publicPackagePhotoUrl(),
                'ingredients' => $this->when($this->medicine->relationLoaded('ingredients'), fn () => $this->medicine->ingredients
                    ->map(fn ($ingredient) => $ingredient->activeIngredient?->only(['name_ar', 'name_en']))->filter()->values()),
            ],
            'pharmacy' => [
                'id' => $this->pharmacy->id,
                'name_en' => $this->pharmacy->name_en,
                'name_ar' => $this->pharmacy->name_ar,
                'city' => $this->pharmacy->city,
                'address' => $this->pharmacy->address,
                'photo_url' => $this->pharmacy->photoUrl('profile'),
                'insurance_companies' => $this->when($this->pharmacy->relationLoaded('acceptedInsurers'),
                    fn () => $this->pharmacy->acceptedInsurers->map->only(['id', 'name', 'name_ar', 'name_en'])),
            ],
            'selling_price' => $this->selling_price,
            'currency' => $this->medicine->currency,
            'distance_km' => $this->when(isset($this->distance_km), fn () => round((float) $this->distance_km, 2)),
            'available_quantity' => (int) $this->available_quantity,
        ];
    }
}
