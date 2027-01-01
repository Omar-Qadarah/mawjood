<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ReviewRequest extends Model
{
    public const REGISTRATION = 'pharmacy_registration';
    public const UPDATE = 'pharmacy_update';
    public const INSURANCE = 'insurance_company';
    public const TYPES = [self::REGISTRATION, self::UPDATE, self::INSURANCE];

    public const PENDING = 'pending';
    public const APPROVED = 'approved';
    public const REJECTED = 'rejected';
    public const STATUSES = [self::PENDING, self::APPROVED, self::REJECTED];

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'approved_data' => 'array',
            'proposed_data' => 'array',
            'submitted_at' => 'datetime',
            'decided_at' => 'datetime',
        ];
    }

    public function isPendingPharmacyReview(): bool
    {
        return $this->status === self::PENDING && in_array($this->type, [self::REGISTRATION, self::UPDATE], true);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by')->whereNull('anonymized_at');
    }

    public function pharmacy(): BelongsTo
    {
        return $this->belongsTo(Pharmacy::class);
    }

    public function insuranceCompany(): BelongsTo
    {
        return $this->belongsTo(InsuranceCompany::class);
    }

    public function revision(): HasOne
    {
        return $this->hasOne(self::class, 'revision_of_id');
    }

    public function changes(): array
    {
        $changes = [];
        foreach ($this->proposed_data as $field => $proposed) {
            $approved = $this->approved_data[$field] ?? null;
            if ($approved !== $proposed) {
                $changes[$field] = ['approved' => $approved, 'proposed' => $proposed];
            }
        }

        return $changes;
    }
}
