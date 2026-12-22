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
            'items.*.strength' => ['nullable', 'string', 'max:50'],
            'items.*.quantity' => ['required', 'integer', 'between:1,4294967295'],
            'exclude_pharmacy_ids' => ['sometimes', 'array', 'list', 'max:100'],
            'exclude_pharmacy_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'group_by' => ['sometimes', 'in:pharmacy'],
            'sort' => ['sometimes', 'string', $this->input('group_by') === 'pharmacy'
                ? 'in:price,distance,rating' : 'in:availability,name_asc,name_desc'],
            'language' => ['sometimes', 'string', 'in:ar,en'],
            'per_page' => ['sometimes', 'integer', 'in:3,6,9,10,12,18,24'],
            'page' => ['sometimes', 'integer', 'between:1,1000'],
        ];
    }
}
