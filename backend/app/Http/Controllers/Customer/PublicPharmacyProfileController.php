<?php

namespace App\Http\Controllers\Customer;

use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\Response;

class PublicPharmacyProfileController extends Controller
{
    public function __invoke(Pharmacy $pharmacy): Response
    {
        abort_unless($pharmacy->status === PharmacyStatus::Active, 404);

        return response()->view('customer-pharmacy-profile', [
            'profile' => [
                'id' => $pharmacy->id,
                'name' => $pharmacy->name_en,
                'address' => $pharmacy->address,
                'city' => $pharmacy->city,
                'openingHours' => $pharmacy->opening_hours,
                'coordinates' => [(float) $pharmacy->latitude, (float) $pharmacy->longitude],
                'phone' => $pharmacy->contactPhone(),
                'coverUrl' => $pharmacy->photoUrl('cover') ?? asset('images/customer/empty-door.png'),
                'photoUrl' => $pharmacy->photoUrl('profile'),
            ],
            'medicineUrl' => route('api.v1.pharmacies.medicines', $pharmacy, absolute: false),
        ])->header('Cache-Control', 'no-store');
    }
}
