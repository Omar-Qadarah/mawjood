<?php

namespace App\Http\Resources\Api\V1\Admin;

use App\Models\AuditLog;
use App\Models\InsuranceCompany;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $type = $this->subject_type === User::class ? 'Customer' : class_basename($this->subject_type);
        $legacy = $this->action === AuditLog::UPDATED_WITHOUT_ACTOR;
        $action = $legacy ? 'pharmacy.updated' : $this->action;
        $details = $request->routeIs('api.v1.admin.activity-log.show');
        $after = $this->new_values;
        $before = $this->old_values;
        $names = fn ($field) => $after[$field] ?? $before[$field] ?? null;
        $nameEn = $names('name_en') ?? $names('name');
        $nameAr = $names('name_ar');
        $pharmacy = $this->relationLoaded('pharmacy') ? $this->pharmacy : null;
        $actorType = $this->actor_id !== null ? 'named' : ($legacy ? 'unrecorded' : 'system');

        return [
            'id' => $this->id,
            'action' => $request->routeIs('api.v1.admin.activity-log.*') ? $action : $this->action,
            'action_label' => config('audit.actions')[$action] ?? null,
            'subject_type' => $type,
            'subject_id' => $this->subject_id,
            'subject_name' => $nameEn ?? $pharmacy?->name_en ?? "$type #".$this->subject_id,
            'subject_name_ar' => $nameAr ?? $pharmacy?->name_ar,
            'subject_name_en' => $nameEn ?? $pharmacy?->name_en,
            'subject_available' => $details ? $this->available() : $pharmacy !== null,
            'actor' => $this->actor?->name ?? ($legacy ? 'Actor not recorded' : 'System'),
            'actor_type' => $actorType,
            'status' => $this->subject_type === Pharmacy::class ? ($after['status'] ?? null) : null,
            'customer_cancellation_reason' => $this->when($this->action === 'reservation.cancelled',
                fn () => $after['customer_cancellation_reason'] ?? null),
            'created_at' => $this->created_at,
            'changes' => $this->when($details, fn () => AuditActivity::changes($this->resource)),
        ];
    }

    private function available(): bool
    {
        $subject = $this->subject_type;
        if (! in_array($subject, [Pharmacy::class, Medicine::class, InsuranceCompany::class, User::class, Reservation::class, ReviewRequest::class], true)) {
            return false;
        }

        return $subject::query()->whereKey($this->subject_id)->exists();
    }
}

