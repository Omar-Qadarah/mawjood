<?php

namespace App\Actions\Reservation;

use Illuminate\Http\Exceptions\HttpResponseException;

final class ReservationConflict extends HttpResponseException
{
    public function __construct(string $code, string $message)
    {
        parent::__construct(response()->json(['code' => $code, 'message' => $message], 409));
    }
}
