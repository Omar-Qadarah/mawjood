<?php

namespace App\Http\Requests\Api\V1\Admin;

use Illuminate\Foundation\Http\FormRequest;

class SaveInventoryListingRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'pharmacy_id' => $this->isMethod('POST') ? ['required', 'integer', 'exists:pharmacies,id'] : ['prohibited'],
            'medicine_id' => $this->isMethod('POST') ? ['required', 'integer', 'exists:medicines,id'] : ['prohibited'],
            'selling_price' => ['required', 'numeric', 'decimal:0,3', 'between:0,9999999.999'],
            'is_listed' => ['required', 'boolean'],
            'expected_price' => ['required_with:expected_listed', 'numeric', 'decimal:0,3', 'between:0,9999999.999'],
            'expected_listed' => ['required_with:expected_price', 'boolean'],
            'first_batch' => [$this->isMethod('POST') ? 'sometimes' : 'prohibited', 'array:batch_no,expiry_date,quantity,purchase_unit_cost'],
            'first_batch.batch_no' => ['required_with:first_batch', 'string', 'max:60'],
            'first_batch.expiry_date' => ['required_with:first_batch', 'date_format:Y-m-d'],
            'first_batch.quantity' => ['required_with:first_batch', 'integer', 'min:1', 'max:2147483647'],
            'first_batch.purchase_unit_cost' => ['required_with:first_batch', 'numeric', 'decimal:0,3', 'min:0', 'max:9999999.999'],
        ];
    }
}
