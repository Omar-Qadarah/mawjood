<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PharmacyMapController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        if ($request->query('view') === 'options') {
            return response()->json(['data' => Pharmacy::query()->orderBy('name_en')
                ->toBase()->get(['id', 'name_en', 'name_ar', 'governorate'])]);
        }

        $completed = DB::table('reservations')->where('status', ReservationStatus::Completed->value);
        $counts = (clone $completed)->selectRaw('pharmacy_id, COUNT(*) AS total')
            ->groupBy('pharmacy_id')->pluck('total', 'pharmacy_id');

        $sites = Pharmacy::query()->orderBy('name_en')
            ->get(['id', 'name_en', 'name_ar', 'city', 'governorate', 'latitude', 'longitude', 'status']);

        return response()->json([
            'data' => $sites->map(fn (Pharmacy $site) => [
                ...$site->toArray(),
                'completed_reservations' => (int) $counts->get($site->id, 0),
            ]),
        ]);
    }
}
