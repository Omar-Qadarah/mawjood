<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class AdjustStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['sometimes', 'in:adjustment,write_off'],
            'quantity' => ['required', 'integer', 'not_in:0', 'between:-2147483648,2147483647',
                ...($this->input('type') === 'write_off' ? ['max:-1'] : [])],
            'expected_on_hand' => ['sometimes', 'integer', 'between:0,4294967295'],
            'reason' => ['required', 'string', 'max:255'],
            'request_key' => ['nullable', 'uuid'],
        ];
    }
}
