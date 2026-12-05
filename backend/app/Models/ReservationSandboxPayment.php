<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ReservationSandboxPayment extends Model
{
    protected $fillable = ['reservation_id', 'checkout_key', 'stripe_session_id', 'usd_cents', 'expires_at', 'paid_at'];

    public function blocksCancellationLocally(): bool
    {
        return $this->paid_at !== null || $this->expires_at->isFuture();
    }

    protected function casts(): array
    {
        return ['usd_cents' => 'integer', 'expires_at' => 'datetime', 'paid_at' => 'datetime'];
    }
}
