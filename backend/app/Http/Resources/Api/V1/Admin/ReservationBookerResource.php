<?php

namespace App\Http\Resources\Api\V1\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReservationBookerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->user_id,
            'name' => $this->user?->name,
            'anonymized' => $this->user?->anonymized_at !== null,
            'last_reserved_at' => $this->last_reserved_at,
            'reservation_count' => (int) $this->reservation_count,
        ];
    }
}

