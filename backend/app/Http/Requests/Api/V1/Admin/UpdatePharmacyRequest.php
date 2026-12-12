<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Http\Requests\Api\V1\Pharmacy\PharmacyDetailsRequest;

class UpdatePharmacyRequest extends PharmacyDetailsRequest
{
    public function rules(): array
    {
        return parent::rules() + self::insurerRules() + StagePharmacyReviewPhotos::rules()
            + ['owner_email' => ['sometimes', 'nullable', 'email', 'max:190']];
    }
}
