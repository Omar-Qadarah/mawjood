<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\StripeReservationCheckout;
use App\Http\Controllers\Controller;
use App\Support\StripeReservationSandbox;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Stripe\Checkout\Session;
use Stripe\Exception\SignatureVerificationException;
use Stripe\PaymentIntent;
use Stripe\Refund;
use Stripe\Webhook;
use UnexpectedValueException;

class StripeReservationWebhookController extends Controller
{
    public function __invoke(Request $request, StripeReservationCheckout $checkout): Response
    {
        abort_unless(StripeReservationSandbox::enabled(), 404);

        try {
            $event = Webhook::constructEvent($request->getContent(), $request->header('Stripe-Signature', ''),
                config('services.stripe_reservations.webhook_secret'));
        } catch (UnexpectedValueException | SignatureVerificationException) {
            return response('Invalid Stripe event signature.', 400);
        }

        if ($event->livemode !== false) {
            return response()->noContent();
        }

        $object = $event->data->object;
        match (true) {
            $object instanceof Session && in_array($event->type, ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], true)
                => $checkout->recordPaid($object),
            $object instanceof PaymentIntent && $event->type === 'payment_intent.payment_failed' && is_int($event->created)
                => $checkout->recordFailure($object, $event->created),
            $object instanceof Refund && in_array($event->type, ['refund.created', 'refund.updated', 'refund.failed'], true) && is_int($event->created)
                => $checkout->recordRefund($object, $event->created, $event->type === 'refund.failed'),
            default => null,
        };

        return response()->noContent();
    }
}
