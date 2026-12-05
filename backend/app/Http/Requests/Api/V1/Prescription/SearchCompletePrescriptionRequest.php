<?php

namespace App\Http\Requests\Api\V1\Prescription;

use App\Enums\PlatformRole;
use Illuminate\Foundation\Http\FormRequest;

class SearchCompletePrescriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return $user->is_active && $user->platform_role === PlatformRole::Customer;
    }

    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'list', 'min:1', 'max:12'],
            'items.*' => ['required', 'array:name,strength,quantity'],
            'items.*.name' => ['required', 'string', 'max:100'],
            'items.*.strength' => ['required', 'string', 'max:50'],
            'items.*.quantity' => ['required', 'integer', 'between:1,4294967295'],
            'exclude_pharmacy_ids' => ['sometimes', 'array', 'list', 'max:100'],
            'exclude_pharmacy_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'page' => ['sometimes', 'integer', 'between:1,1000'],
        ];
    }
}
