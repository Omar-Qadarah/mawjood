<?php

namespace App\Http\Requests\Api\V1\Prescription;

class ReadPrescriptionRequest extends StorePrescriptionRequest
{
    public function rules(): array
    {
        return parent::rules() + ['consent' => ['required', 'accepted']];
    }
}
