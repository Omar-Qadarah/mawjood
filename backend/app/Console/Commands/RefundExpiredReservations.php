<?php

namespace App\Console\Commands;

use App\Actions\Reservation\StripeReservationCheckout;
use App\Enums\ReservationStatus;
use App\Models\ReservationSandboxPayment;
use App\Support\StripeReservationSandbox;
use Illuminate\Console\Command;
use Throwable;

class RefundExpiredReservations extends Command
{
    protected $signature = 'reservations:refund-expired';

    protected $description = 'Refund Stripe test payments after reservations expire uncollected';

    public function handle(StripeReservationCheckout $checkout): int
    {
        if (! StripeReservationSandbox::enabled()) {
            return self::SUCCESS;
        }

        $errors = 0;
        ReservationSandboxPayment::query()
            ->whereNotNull('paid_at')
            ->where(fn ($query) => $query->whereNull('expiry_refund_status')->orWhereIn('expiry_refund_status', ['pending', 'requires_action']))
            ->whereHas('reservation', fn ($query) => $query->where('status', ReservationStatus::Expired->value)
                ->where('pickup_deadline', '<=', now())->whereColumn('pickup_deadline', '<=', 'status_changed_at'))
            ->whereNotExists(fn ($query) => $query->from('reservation_notifications')->where('event', 'refunded')
                ->whereColumn('reservation_id', 'reservation_sandbox_payments.reservation_id'))
            ->with(['reservation.user', 'reservation.pharmacy'])
            ->chunkById(100, function ($payments) use ($checkout, &$errors): void {
                foreach ($payments as $payment) {
                    if (! $payment->reservation->user || ! StripeReservationSandbox::allows($payment->reservation, $payment->reservation->user)) {
                        continue;
                    }

                    try {
                        $status = $checkout->refundExpiredPayment($payment);
                        if (in_array($status, ['failed', 'canceled', 'partial'], true)) {
                            $errors++;
                            $this->error('Stripe test refund needs review for reservation '.$payment->reservation_id.' ('.$status.').');
                        }
                    } catch (Throwable $exception) {
                        $errors++;
                        report($exception);
                        $this->error('Could not verify the Stripe test refund for reservation '.$payment->reservation_id.'. It will be retried.');
                    }
                }
            });

        return $errors === 0 ? self::SUCCESS : self::FAILURE;
    }
}
