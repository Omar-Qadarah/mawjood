<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Http\Requests\Api\V1\Pharmacy\PharmacyDetailsRequest;

class UpdatePharmacyRequest extends PharmacyDetailsRequest
{
    public function rules(): array
    {
        return parent::rules() + ['owner_email' => ['sometimes', 'nullable', 'email', 'max:190']];
    }
}
