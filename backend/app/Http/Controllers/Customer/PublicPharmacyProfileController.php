<?php

namespace App\Http\Controllers\Customer;

use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

class PublicPharmacyProfileController extends Controller
{
    public function __invoke(Pharmacy $pharmacy): Response
    {
        abort_unless($pharmacy->status === PharmacyStatus::Active, 404);

        $photoPath = $pharmacy->photoPath('cover');
        if (! str_starts_with($photoPath ?? '', 'directory-pharmacy-photos/')) {
            $photoPath = $pharmacy->photoPath('profile');
        }
        $photoCredit = str_starts_with($photoPath ?? '', 'directory-pharmacy-photos/')
            ? Storage::disk('local')->json($photoPath.'.json')
            : null;

        $openingHours = $pharmacy->opening_hours;
        $sampleOpeningHours = $openingHours && app()->environment('local')
            && Storage::disk('local')->exists(
                'demo-pharmacy-hours/'.$pharmacy->id.'/'.hash('sha256', json_encode($openingHours, JSON_THROW_ON_ERROR))
            );

        return response()->view('customer-pharmacy-profile', [
            'sampleOpeningHours' => $sampleOpeningHours,
            'photoCredit' => $photoCredit,
            'profile' => [
                'id' => $pharmacy->id,
                'name' => $pharmacy->name_en,
                'address' => $pharmacy->address,
                'city' => $pharmacy->city,
                'jfdaNumber' => ctype_digit($pharmacy->license_no ?? '') ? $pharmacy->license_no : null,
                'openingHours' => $openingHours,
                'coordinates' => [(float) $pharmacy->latitude, (float) $pharmacy->longitude],
                'phone' => $pharmacy->contactPhone(),
                'insurers' => $pharmacy->acceptedInsurers()->pluck('name'),
                'coverUrl' => $pharmacy->photoUrl('cover') ?? asset('images/customer/empty-door.png'),
                'photoUrl' => $pharmacy->photoUrl('profile'),
                'photoPosition' => $pharmacy->photoPath('profile') === $photoPath ? ($photoCredit['focus'] ?? null) : null,
            ],
            'medicineUrl' => route('api.v1.pharmacies.medicines', $pharmacy, absolute: false),
        ])->header('Cache-Control', 'no-store');
    }
}
