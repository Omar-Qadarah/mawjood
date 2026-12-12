<?php

namespace App\Http\Controllers\Api\V1\Reservation;

use App\Actions\Reservation\CancelReservationAction;
use App\Actions\Reservation\CreateReservationAction;
use App\Actions\Reservation\AttachPickupDocumentsAction;
use App\Actions\Reservation\IssuePickupCodeAction;
use App\Actions\Reservation\QuoteReservationAction;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Reservation\QuoteReservationRequest;
use App\Http\Requests\Api\V1\Reservation\StoreReservationRequest;
use App\Http\Resources\Api\V1\Reservation\ReservationResource;
use App\Models\Reservation;
use App\Support\CustomerCancellation;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

use Illuminate\Validation\Rule;

class ReservationController extends Controller
{
    public function ratePharmacy(Request $request, Reservation $reservation): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        abort_unless((int) $reservation->user_id === (int) $user->id, 404);
        abort_unless($reservation->status === ReservationStatus::Completed, 409, 'Only picked-up reservations can be rated.');
        $data = $request->validate([
            'score' => ['required', 'integer', 'between:1,5'],
            'comment' => ['nullable', 'string', 'max:500'],
        ]);

        Reservation::query()->whereKey($reservation->id)->where('user_id', $user->id)
            ->where('status', ReservationStatus::Completed->value)->whereNull('pharmacy_score')
            ->update([
                'pharmacy_score' => $data['score'],
                'pharmacy_review_comment' => $data['comment'] ?? null,
                'pharmacy_reviewed_at' => now(),
            ]);

        $reservation->refresh();

        return response()->json(['data' => [
            'pharmacy_score' => $reservation->pharmacy_score,
            'pharmacy_review_comment' => $reservation->pharmacy_review_comment,
        ]],
            headers: ['Cache-Control' => 'private, no-store']);
    }

    public function cancel(Request $request, Reservation $reservation, CancelReservationAction $action): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        abort_unless((int) $reservation->user_id === (int) $user->id, 404);
        $data = $request->validate(['reason' => ['required', 'string', Rule::in(array_keys(CustomerCancellation::REASONS))]]);
        $cancelled = $action->forCustomer($reservation, $user, $data['reason']);

        return response()->json(['data' => ['id' => $cancelled->id, 'status' => $cancelled->status]],
            headers: ['Cache-Control' => 'private, no-store']);
    }

    public function pickupCode(Request $request, Reservation $reservation, IssuePickupCodeAction $action): JsonResponse
    {
        $data = $request->validate(['payment_method' => ['sometimes', Rule::in(['cash'])]]);
        $code = $action->execute($reservation, $request->user(), ($data['payment_method'] ?? null) === 'cash');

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
