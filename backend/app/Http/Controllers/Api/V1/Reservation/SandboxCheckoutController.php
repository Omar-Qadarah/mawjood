<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\StripeReservationCheckout;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Support\StripeReservationSandbox;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SandboxCheckoutController extends Controller
{
    public function start(Request $request, Reservation $reservation, StripeReservationCheckout $checkout): JsonResponse
    {
        $url = $checkout->start($reservation, $request->user());

        return response()->json(['data' => ['url' => $url]], headers: ['Cache-Control' => 'no-store']);
    }

    public function reconcile(Request $request, Reservation $reservation, StripeReservationCheckout $checkout): JsonResponse
    {
        $checkout->reconcile($reservation, $request->user());

        return response()->json(['data' => StripeReservationSandbox::summary($reservation, $request->user())],
            headers: ['Cache-Control' => 'no-store']);
    }
}
