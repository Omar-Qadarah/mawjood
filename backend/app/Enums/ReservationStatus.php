<?php

namespace App\Enums;

enum ReservationStatus: string
{
    case Pending = 'pending';
    case Confirmed = 'confirmed';
    case Rejected = 'rejected';
    case Cancelled = 'cancelled';
    case Completed = 'completed';
    case Expired = 'expired';

    public function isUnfulfilled(): bool
    {
        return match ($this) {
            self::Rejected, self::Cancelled, self::Expired => true,
            default => false,
        };
    }
}
