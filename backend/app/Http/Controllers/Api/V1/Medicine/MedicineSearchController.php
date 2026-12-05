<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\InventoryItem;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MedicineSearchController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $prescriptionMatch = $request->routeIs('api.v1.prescriptions.matches');
        if ($prescriptionMatch) {
            $user = $request->user();
            abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        }

        $filters = $request->validate([
            'search' => ['required', 'string', 'max:150'],
            'radius' => ['nullable', 'integer', Rule::in([2, 5, 10, 20])],
            'sort' => ['nullable', Rule::in(['distance', 'price'])],
            'insurer_id' => ['nullable', 'integer', Rule::exists('insurance_companies', 'id')->where('is_active', true)],
        ] + ($prescriptionMatch ? ['strength' => ['required', 'string', 'max:50']] : []));
        $query = InventoryItem::query()->publicMedicineSearch($filters['search'], today('Asia/Amman')->toDateString())
            ->with('pharmacy.acceptedInsurers');

        if ($prescriptionMatch) {
            $strength = strtr(mb_strtolower($filters['strength']), [
                '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4',
                '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
                '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4',
                '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
                '٫' => '.', '٪' => '%',
                'ميكروغرام' => 'mcg', 'مليلتر' => 'ml', 'ملليتر' => 'ml',
                'ملليغرام' => 'mg', 'مليغرام' => 'mg', 'ملغ' => 'mg', 'ملجم' => 'mg',
                'مغ' => 'mg', 'مجم' => 'mg',
                'غرام' => 'g', 'لكل' => ' per ',
            ]);
            $strength = preg_replace('/\s+per\s+(tablet|capsule)$/u', '', $strength);
            $strength = preg_replace(['/\s+per\s+/u', '/\s+/u'], ['/', ''], $strength);
            $query->whereHas('medicine', fn ($medicine) => $medicine->whereRaw(
                "REPLACE(REPLACE(REGEXP_REPLACE(LOWER(TRIM(strength_text)), ' per (tablet|capsule)$', ''), ' per ', '/'), ' ', '') = ?",
                [$strength],
            ));
        }

        $sort = $filters['sort'] ?? null;
        $radius = $filters['radius'] ?? null;
        $nearby = $radius !== null || $sort === 'distance';

        if ($nearby) {
            $customer = Auth::guard('sanctum')->user();
            abort_unless($customer, 401, 'Sign in to search by distance.');
            abort_unless($customer->is_active && $customer->platform_role === PlatformRole::Customer, 403);
            $address = $customer->savedAddress()->first();
            if ($address === null) {
                throw ValidationException::withMessages(['address' => 'Save your address before searching nearby.']);
            }

            $distance = Pharmacy::query()->whereColumn('pharmacies.id', 'inventory_items.pharmacy_id')
                ->selectRaw('12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)
                    + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2))))',
                    [$address->latitude, $address->latitude, $address->longitude]);
            $query->addSelect(['distance_km' => $distance]);
            if ($radius !== null) {
                $query->where($distance, '<=', $radius);
            }
        }

        if (isset($filters['insurer_id'])) {
            $query->whereHas('pharmacy.acceptedInsurers', fn ($insurers) => $insurers->whereKey($filters['insurer_id']));
        }

        if ($sort === 'price') {
            $query->reorder('selling_price')->orderBy('id');
        } elseif ($nearby) {
            $query->reorder('distance_km')->orderBy('id');
        }

        $results = $query->paginate(10);
        if (! $prescriptionMatch) {
            $results->withQueryString();
        }
        $response = MedicineSearchResource::collection($results)->response();

        return ($nearby || $prescriptionMatch) ? $response->header('Cache-Control', 'private, no-store') : $response;
    }
}
