<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Enums\ReservationStatus;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class ReservationFilters
{
    public function validate(Request $request, bool $ownerView): array
    {
        $filters = $request->validate([
            'reference' => $ownerView ? ['sometimes', 'regex:/^[0-9]{1,20}$/D'] : ['prohibited'],
            'status' => ['nullable', Rule::enum(ReservationStatus::class)],
            'pharmacy_id' => ['nullable', 'integer', 'min:1', 'exists:pharmacies,id'],
            'governorate' => ['nullable', Rule::in(array_keys(config('jordan')))],
            'search' => ['nullable', 'string', 'max:150'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'date_basis' => $ownerView ? ['prohibited'] : ['nullable', Rule::in(['created', 'completed'])],
            'has_service_fee' => $ownerView ? ['prohibited'] : ['sometimes', 'boolean'],
            'deadline' => ['nullable', Rule::in($ownerView ? ['upcoming', 'awaiting_response'] : ['upcoming'])],
            'view' => ['nullable', Rule::in($ownerView ? ['week', 'pending_codes', 'priorities', 'table', 'window'] : ['bookers', 'week'])],
            'day' => ['sometimes', 'required', 'date_format:Y-m-d'],
            'customer_id' => $ownerView ? ['prohibited'] : ['nullable', 'integer', 'min:1'],
            'issue' => $ownerView ? ['nullable', Rule::in(['blocked_stock'])] : ['prohibited'],
            'payment' => ['nullable', Rule::in(['card', 'cash', 'awaiting', 'refunded', 'processing', 'review'])],
            'include_priorities' => $ownerView ? ['sometimes', 'boolean'] : ['prohibited'],
            'today' => $ownerView ? ['sometimes', 'boolean'] : ['prohibited'],
        ]);

        return $filters;
    }
}
