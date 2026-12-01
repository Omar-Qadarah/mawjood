<?php

namespace App\Http\Requests\Api\V1\Reservation;

class StoreReservationRequest extends QuoteReservationRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'prescription_id' => ['nullable', 'integer', 'min:1'],
            'customer_note' => ['nullable', 'string', 'max:500'],
            'idempotency_key' => ['required', 'string', 'max:64', 'regex:/^[a-zA-Z0-9._:-]+$/D'],
            'expected_total' => ['required_with:expected_currency', 'string', 'regex:/^\d{1,23}\.\d{3}$/D'],
            'expected_currency' => ['required_with:expected_total', 'string', 'regex:/^[A-Z]{3}$/D'],
        ];
    }
}
