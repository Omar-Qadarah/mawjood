<?php

namespace App\Http\Requests\Api\V1\Pharmacy;

use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
class UpdateOwnedPharmacyRequest extends PharmacyDetailsRequest
{
    public function rules(): array
    {
        return array_replace(parent::rules() + StagePharmacyReviewPhotos::rules(), self::insurerRules(), [
            'license_no' => ['missing'],
            'status' => ['missing'],
        ]);
    }
}
