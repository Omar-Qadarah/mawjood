<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class OwnerPharmacyInsuranceController extends Controller
{
    public function show(Pharmacy $pharmacy): JsonResponse
    {
        return response()->json(['data' => $pharmacy->acceptedInsurers()->pluck('insurance_companies.id')]);
    }

    public function update(Request $request, Pharmacy $pharmacy): JsonResponse
    {
        $fields = $request->validate([
            'insurer_ids' => ['present', 'array', 'max:100'],
            'insurer_ids.*' => ['required', 'integer', 'distinct', Rule::exists('insurance_companies', 'id')->where('is_active', true)],
        ]);

        DB::transaction(function () use ($pharmacy, $fields) {
            $locked = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
            $inactive = $locked->insuranceCompanies()->where('insurance_companies.is_active', false)
                ->pluck('insurance_companies.id')->all();
            $locked->insuranceCompanies()->sync([...$inactive, ...$fields['insurer_ids']]);
        });

        return $this->show($pharmacy);
    }
}
