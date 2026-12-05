<?php

namespace App\Enums;

enum ReservationDeclineReason: string
{
    case MedicineUnavailable = 'medicine_unavailable';
    case InsufficientStock = 'insufficient_stock';
    case PrescriptionUnverified = 'prescription_unverified';
    case UnableToFulfill = 'unable_to_fulfill';
    case Other = 'other';

    public function label(): string
    {
        return match ($this) {
            self::MedicineUnavailable => 'Medicine unavailable',
            self::InsufficientStock => 'Insufficient stock',
            self::PrescriptionUnverified => 'Prescription could not be verified',
            self::UnableToFulfill => 'Unable to fulfill pickup',
            self::Other => 'Other',
        };
    }
}
