<?php

namespace App\Actions\Reservation;

use Illuminate\Http\Exceptions\HttpResponseException;

final class ReservationConflict extends HttpResponseException
{
    public function __construct(string $code, string $message, array $context = [])
    {
        parent::__construct(response()->json(['code' => $code, 'message' => $message] + $context, 409));
    }
}
