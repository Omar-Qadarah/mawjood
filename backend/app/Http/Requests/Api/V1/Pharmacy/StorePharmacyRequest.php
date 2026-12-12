<?php

namespace App\Http\Requests\Api\V1\Pharmacy;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Enums\PlatformRole;

class StorePharmacyRequest extends PharmacyDetailsRequest
{
    public function authorize(): bool
    {
        return $this->user()?->is_active && $this->user()->platform_role === PlatformRole::Customer;
    }

    public function rules(): array
    {
        return array_replace(parent::rules() + StagePharmacyReviewPhotos::rules(), self::insurerRules(), ['status' => ['prohibited'], 'insurance_suggestion' => ['sometimes', 'required', 'string', 'max:120', 'regex:/\S/u']]);
    }
}
