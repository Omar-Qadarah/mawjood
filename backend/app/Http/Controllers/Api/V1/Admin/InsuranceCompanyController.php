<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\InsuranceCompany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InsuranceCompanyController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:120']]);

        return response()->json(InsuranceCompany::query()
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where('name', 'like', '%'.$search.'%'))
            ->orderBy('name')->paginate(20));
    }

    public function publicIndex(): JsonResponse
    {
        return response()->json(['data' => InsuranceCompany::query()->where('is_active', true)
            ->orderBy('name')->get(['id', 'name'])]);
    }

    public function store(Request $request): JsonResponse
    {
        $fields = $request->validate(['name' => ['required', 'string', 'max:120', 'unique:insurance_companies']]);

        return response()->json(['data' => InsuranceCompany::create($fields)->refresh()], 201);
    }

    public function update(Request $request, InsuranceCompany $insurer): JsonResponse
    {
        $fields = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120', Rule::unique('insurance_companies')->ignore($insurer)],
            'is_active' => ['sometimes', 'required', 'boolean'],
        ]);

        $insurer->update($fields);

        return response()->json(['data' => $insurer]);
    }
}
