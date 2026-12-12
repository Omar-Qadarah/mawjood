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
    public function __invoke(Request $request, GroupedPharmacySearch $groupedSearch): JsonResponse
    {
        $prescriptionMatch = $request->routeIs('api.v1.prescriptions.matches');
        if (!$prescriptionMatch && $request->query('group_by') === 'pharmacy') {
            return $groupedSearch->respond($request);
        }
        if ($prescriptionMatch) {
            $user = $request->user();
            abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        }

        $filters = $request->validate([
            'search' => ['required', 'string', 'max:150'],
            'radius' => ['nullable', 'integer', Rule::in([2, 5, 10, 20])],
            'sort' => ['nullable', Rule::in(['distance', 'price'])],
            'insurer_id' => ['nullable', 'integer', Rule::exists('insurance_companies', 'id')->where('is_active', true)],
        ] + ($prescriptionMatch ? ['strength' => ['nullable', 'string', 'max:50']] : []));
        $query = InventoryItem::query()->publicMedicineSearch($filters['search'], today('Asia/Amman')->toDateString())
            ->with('pharmacy.acceptedInsurers');

        if ($prescriptionMatch && isset($filters['strength'])) {
            $query->whereHas('medicine', fn ($medicine) => $medicine->matchingPrescriptionStrength($filters['strength']));
        }

        $sort = $filters['sort'] ?? null;
        $radius = $filters['radius'] ?? null;
        $nearby = $radius !== null || $sort === 'distance';

        if ($nearby) {
            $customer = Auth::guard('sanctum')->user();
            abort_unless($customer !== null, 401, 'Sign in to search by distance.');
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
                $query->whereRaw('('.$distance->toSql().') <= ?', [...$distance->getBindings(), (int) $radius]);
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
