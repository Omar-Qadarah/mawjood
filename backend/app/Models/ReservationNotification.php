<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReservationNotification extends Model
{
    public $timestamps = false;

    protected $fillable = ['reservation_id', 'user_id', 'event', 'occurred_at'];

    protected function casts(): array
    {
        return ['occurred_at' => 'datetime', 'read_at' => 'datetime', 'dismissed_at' => 'datetime'];
    }

    public function reservation(): BelongsTo
    {
        return $this->belongsTo(Reservation::class);
    }
}
