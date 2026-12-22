<?php

namespace App\Http\Requests\Api\V1\Reservation;

class StoreReservationRequest extends QuoteReservationRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'continued_from_reservation_id' => ['nullable', 'integer', 'min:1'],
            'continuation_version' => ['required_with:continued_from_reservation_id', 'string', 'regex:/^[a-f0-9]{64}$/D'],
            'remaining_items' => ['sometimes', 'array', 'list', 'max:12'],
            'remaining_items.*' => ['required', 'array:name,strength,quantity'],
            'remaining_items.*.name' => ['required', 'string', 'max:100'],
            'remaining_items.*.strength' => ['nullable', 'string', 'max:50'],
            'remaining_items.*.quantity' => ['required', 'integer', 'between:1,4294967295'],
            'prescription_id' => ['nullable', 'integer', 'min:1'],
            'customer_note' => ['nullable', 'string', 'max:500'],
            'confirmed_duplicate_of' => ['sometimes', 'nullable', 'integer', 'min:1'],
            'idempotency_key' => ['required', 'string', 'max:64', 'regex:/^[a-zA-Z0-9._:-]+$/D'],
            'expected_total' => ['required_with:expected_currency', 'string', 'regex:/^\d{1,23}\.\d{3}$/D'],
            'expected_currency' => ['required_with:expected_total', 'string', 'regex:/^[A-Z]{3}$/D'],
        ];
    }
}
