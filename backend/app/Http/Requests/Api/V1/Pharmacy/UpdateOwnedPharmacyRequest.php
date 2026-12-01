<?php

namespace App\Http\Requests\Api\V1\Pharmacy;

class UpdateOwnedPharmacyRequest extends PharmacyDetailsRequest
{
    public function rules(): array
    {
        return array_replace(parent::rules(), [
            'license_no' => ['missing'],
            'status' => ['missing'],
        ]);
    }
}
