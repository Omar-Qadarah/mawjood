<?php

namespace App\Support;

final class CustomerCancellation
{
    public const REASONS = [
        'no_longer_needed' => 'No longer needed',
        'found_elsewhere' => 'Found it elsewhere',
        'ordered_by_mistake' => 'Ordered by mistake',
        'unable_to_pick_up' => 'Unable to pick up',
        'other' => 'Other',
    ];

    public const CONTACT_PHARMACY = 'Contact the pharmacy to cancel this reservation because a Stripe test checkout was started.';
}
