<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\CreateReservationAction;
use App\Actions\Reservation\AttachPickupDocumentsAction;
use App\Actions\Reservation\IssuePickupCodeAction;
use App\Actions\Reservation\QuoteReservationAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Reservation\QuoteReservationRequest;
use App\Http\Requests\Api\V1\Reservation\StoreReservationRequest;
use App\Http\Resources\Api\V1\Reservation\ReservationResource;
use App\Models\Reservation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReservationController extends Controller
{
    public function pickupCode(Request $request, Reservation $reservation, IssuePickupCodeAction $action): JsonResponse
    {
        $code = $action->execute($reservation, $request->user());

        return response()->json(['data' => ['pickup_code' => $code]], 201, ['Cache-Control' => 'no-store']);
    }

    public function attachPickupDocuments(Request $request, Reservation $reservation, AttachPickupDocumentsAction $attach): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && (int) $user->id === (int) $reservation->user_id, 404);
        $data = $request->validate(['prescription_id' => ['required', 'integer', 'min:1']]);
        $reservation = $attach->execute($reservation, $user, (int) $data['prescription_id']);

        return ReservationResource::make($reservation)->response()->header('Cache-Control', 'private, no-store');
    }

    public function quote(QuoteReservationRequest $request, QuoteReservationAction $action): JsonResponse
    {
        return response()->json(['data' => $action->execute($request->user(), $request->validated())], headers: ['Cache-Control' => 'no-store']);
    }

    public function show(Request $request, Reservation $reservation): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && (int) $reservation->user_id === (int) $user->id, 404);

        return ReservationResource::make($reservation->load('items'))->response()
            ->header('Cache-Control', 'no-store');
    }

    public function store(StoreReservationRequest $request, CreateReservationAction $action): JsonResponse
    {
        $reservation = $action->execute($request->user(), $request->validated());

        return ReservationResource::make($reservation)->response()
            ->setStatusCode($reservation->wasRecentlyCreated ? 201 : 200)->header('Cache-Control', 'private, no-store');
    }
}
