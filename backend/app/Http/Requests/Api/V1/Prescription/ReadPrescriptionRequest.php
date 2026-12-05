<?php

namespace App\Http\Requests\Api\V1\Prescription;

class ReadPrescriptionRequest extends StorePrescriptionRequest
{
    public function rules(): array
    {
        return array_replace(parent::rules(), [
            'picker_id' => ['prohibited'],
            'provider' => ['sometimes', 'in:ollama,gemini'],
            'consent' => ['required', 'accepted'],
            'gemini_consent' => $this->input('provider') === 'gemini' ? ['required', 'accepted'] : ['prohibited'],
        ]);
    }
}
