<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReviewReservationRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'status' => ['required', Rule::enum(ReservationStatus::class)->only([
                ReservationStatus::Confirmed, ReservationStatus::Rejected,
            ])],
            'decline_reason_code' => ['required_if:status,rejected', 'prohibited_unless:status,rejected', Rule::enum(ReservationDeclineReason::class)],
            'internal_decline_note' => ['prohibited_unless:status,rejected', 'nullable', 'string', 'max:255'],
            'rejection_reason' => ['prohibited'],
        ];
    }
}
