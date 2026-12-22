<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReservationSandboxPayment extends Model
{
    protected $fillable = ['reservation_id', 'checkout_key', 'stripe_session_id', 'stripe_payment_intent_id', 'usd_cents', 'expires_at', 'paid_at'];

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class);
    }

    public function refundBlocksPickup(): bool
    {
        return in_array($this->expiry_refund_status, ['pending', 'requires_action', 'partial', 'succeeded'], true);
    }

    public function blocksCancellationLocally(): bool
    {
        return $this->paid_at !== null || $this->expires_at->isFuture();
    }

    protected function casts(): array
    {
        return ['usd_cents' => 'integer', 'expires_at' => 'datetime', 'paid_at' => 'datetime'];
    }
}
