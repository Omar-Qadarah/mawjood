<?php

namespace App\Models;

use App\Enums\PharmacyStatus;
use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Support\ReservationPricing;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Reservation extends Model
{
    public const INSUFFICIENT_ELIGIBLE_STOCK = 'insufficient_eligible_stock';

    protected $fillable = [
        'code', 'user_id', 'pharmacy_id', 'prescription_id', 'status',
        'status_changed_at', 'idempotency_key', 'response_deadline', 'customer_note',
        'subtotal', 'service_fee', 'pricing_currency', 'prescription_remainder', 'continued_from_reservation_id',
    ];

    protected $hidden = ['idempotency_key', 'pickup_code_hash', 'prescription_remainder', 'pickup_code_secret', 'rejection_reason', 'pharmacy_review_comment'];

    protected function casts(): array
    {
        return [
            'status' => ReservationStatus::class,
            'pickup_code_secret' => 'encrypted',
            'pickup_documents_required' => 'boolean',
            'prescription_remainder' => 'encrypted:array',
            'continued_from_reservation_id' => 'integer',
            'subtotal' => 'decimal:3',
            'service_fee' => 'decimal:3',
            'cost_of_goods' => 'decimal:3',
            'status_changed_at' => 'datetime',
            'response_deadline' => 'datetime',
            'pickup_deadline' => 'datetime',
            'pharmacy_reviewed_at' => 'datetime',
        ];
    }

    public function scopeWithSalesTotals(Builder $query): Builder
    {
        // Use the prices and purchase costs recorded at pickup, never today's inventory prices.
        return $query
            ->selectRaw('SUM(CASE WHEN pricing_currency = ? THEN subtotal END) AS sales', ['JOD'])
            ->selectRaw('SUM(CASE WHEN pricing_currency = ? THEN subtotal - cost_of_goods END) AS gross_profit', ['JOD'])
            ->selectRaw('COUNT(*) - COUNT(CASE WHEN pricing_currency = ? AND subtotal IS NOT NULL AND cost_of_goods IS NOT NULL THEN 1 END) AS excluded', ['JOD']);
    }

    public function scopeRatedByCustomer(Builder $query): Builder
    {
        return $query->where('status', ReservationStatus::Completed->value)->whereNotNull('pharmacy_score');
    }

    public function scopeDueForExpiry(Builder $query, CarbonInterface $cutoff): Builder
    {
        return $query->where(fn (Builder $due) => $due
            ->where(fn (Builder $pending) => $pending->where('status', ReservationStatus::Pending->value)
                ->where('response_deadline', '<=', $cutoff))
            ->orWhere(fn (Builder $confirmed) => $confirmed->where('status', ReservationStatus::Confirmed->value)
                ->where('pickup_deadline', '<=', $cutoff)));
    }

    public function scopeAwaitingResponse(Builder $query): Builder
    {
        return $query->where('status', ReservationStatus::Pending->value)->where('response_deadline', '>', now());
    }

    public function scopeBlockedByStock(Builder $query): Builder
    {
        $now = now();

        return $query->where('attention_reason', self::INSUFFICIENT_ELIGIBLE_STOCK)
            ->where(fn (Builder $open) => $open
                ->where(fn (Builder $pending) => $pending->where('status', ReservationStatus::Pending->value)
                    ->where('response_deadline', '>', $now))
                ->orWhere(fn (Builder $confirmed) => $confirmed->where('status', ReservationStatus::Confirmed->value)
                    ->where('pickup_deadline', '>', $now)));
    }

    public function scopeNearingDeadline(Builder $query, ?CarbonInterface $asOf = null): Builder
    {
        $now = $asOf ?? now();
        $cutoff = $now->copy()->addHour();

        return $query->where(fn (Builder $due) => $due
            ->where(fn (Builder $pending) => $pending->where('status', ReservationStatus::Pending->value)
                ->where('response_deadline', '>', $now)->where('response_deadline', '<=', $cutoff))
            ->orWhere(fn (Builder $confirmed) => $confirmed->where('status', ReservationStatus::Confirmed->value)
                ->where('pickup_deadline', '>', $now)->where('pickup_deadline', '<=', $cutoff)));
    }

    public function paymentStatus(): ?string
    {
        $payment = $this->sandboxPayment;
        if ($payment?->paid_at) {
            return match ($payment->expiry_refund_status) {
                'succeeded' => 'card_refunded',
                'partial' => 'card_partially_refunded',
                default => 'card_paid',
            };
        }

        if ($this->pickup_payment_method === 'card') {
            return $this->status === ReservationStatus::Confirmed && $this->pickup_deadline?->isFuture()
                ? 'card_pending' : 'card_unpaid';
        }

        // Older cash pickups have no explicit payment method.
        return $this->status === ReservationStatus::Completed ? 'cash_paid' : null;
    }

    public function pricing(): ?array
    {
        if ($this->subtotal === null) {
            return null;
        }

        return ReservationPricing::breakdown($this->subtotal, $this->service_fee, $this->pricing_currency);
    }

    public function customerCancellationWindowOpen(): bool
    {
        return match ($this->status) {
            ReservationStatus::Pending => (bool) $this->response_deadline?->isFuture(),
            ReservationStatus::Confirmed => (bool) $this->pickup_deadline?->isFuture(),
            default => false,
        };
    }

    public function sandboxPayment(): HasOne
    {
        return $this->hasOne(ReservationSandboxPayment::class);
    }

    public function cancellationAudit(): HasOne
    {
        return $this->hasOne(AuditLog::class, 'subject_id')->where('subject_type', self::class)
            ->where('action', 'reservation.cancelled');
    }

    public function declineReason(): ?ReservationDeclineReason
    {
        return $this->status === ReservationStatus::Rejected
            ? ReservationDeclineReason::tryFrom($this->decline_reason_code ?? '')
            : null;
    }

    public function customerDeclineMessage(): ?string
    {
        if ($this->status !== ReservationStatus::Rejected) {
            return null;
        }

        $reason = $this->declineReason();

        return $reason === null || $reason === ReservationDeclineReason::Other
            ? 'The pharmacy declined this reservation. Contact the pharmacy for details.'
            : $reason->label();
    }

    public function pickupReceipt(): ?array
    {
        if ($this->status !== ReservationStatus::Completed || ($pricing = $this->pricing()) === null) {
            return null;
        }

        return ['reservation_code' => $this->code, 'picked_up_at' => $this->status_changed_at] + $pricing;
    }

    public function pickupCodeLocked(): bool
    {
        return $this->pickup_attempts >= 5;
    }

    public function hashPickupCode(string $code): string
    {
        return hash_hmac('sha256', $this->id.':'.$code, config('app.key'));
    }

    public function requiresPickupDocuments(): bool
    {
        return $this->pickup_documents_required ?? $this->items()
            ->whereHas('inventoryItem.medicine', fn (Builder $medicine) => $medicine->where('dispensing_class', 'prescription'))
            ->exists();
    }

    public function hasPickupDocuments(): bool
    {
        return $this->prescription?->hasPickupDocuments() ?? false;
    }

    public function pharmacyDocumentWindowOpen(): bool
    {
        return $this->customerCancellationWindowOpen() && $this->pharmacy?->status === PharmacyStatus::Active;
    }

    public function acceptsPickupDocuments(): bool
    {
        return in_array($this->status, [ReservationStatus::Pending, ReservationStatus::Confirmed], true);
    }

    public function prescriptionContinuation(): HasOne
    {
        return $this->hasOne(self::class, 'continued_from_reservation_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function prescription(): BelongsTo
    {
        return $this->belongsTo(Prescription::class);
    }

    public function pharmacy(): BelongsTo
    {
        return $this->belongsTo(Pharmacy::class);
    }

    public function allocations(): HasManyThrough
    {
        return $this->hasManyThrough(BatchAllocation::class, ReservationItem::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(ReservationItem::class);
    }
}
