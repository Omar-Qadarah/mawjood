<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Models\AuditLog;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $type = $this->subject_type === User::class ? 'Customer' : class_basename($this->subject_type);

        return [
            'id' => $this->id,
            'action' => $this->action,
            'subject_type' => $type,
            'subject_id' => $this->subject_id,
            'subject_name' => $this->subject_type === Pharmacy::class
                ? ($this->new_values['name_en'] ?? $this->old_values['name_en'] ?? $this->whenLoaded('pharmacy', fn () => $this->pharmacy->name_en, null) ?? "$type #".$this->subject_id)
                : "$type #".$this->subject_id,
            'subject_available' => $this->relationLoaded('pharmacy') && $this->pharmacy !== null,
            'actor' => $this->actor?->name ?? ($this->action === AuditLog::UPDATED_WITHOUT_ACTOR ? 'Actor not recorded' : 'System'),
            'status' => $this->subject_type === Pharmacy::class ? ($this->new_values['status'] ?? null) : null,
            'customer_cancellation_reason' => $this->when($this->action === 'reservation.cancelled',
                fn () => $this->new_values['customer_cancellation_reason'] ?? null),
            'created_at' => $this->created_at,
        ];
    }
}
