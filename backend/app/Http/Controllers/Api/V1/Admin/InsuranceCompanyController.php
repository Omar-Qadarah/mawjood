<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Insurance\SaveInsuranceCompany;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\SaveInsuranceCompanyRequest;
use App\Models\InsuranceCompany;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class InsuranceCompanyController extends Controller
{
    public function __construct(
        private readonly SaveInsuranceCompany $companies,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:120'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        $companies = InsuranceCompany::query();
        if (isset($filters['search'])) {
            $pattern = '%'.strtr($filters['search'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $companies->where(fn ($names) => $names
                ->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("name_en LIKE ? ESCAPE '!'", [$pattern]));
        }

        if (isset($filters['status'])) {
            $companies->where('is_active', $filters['status'] === 'active');
        }

        $companies = AdminTableSort::apply($request, $companies, [
            'name' => 'name',
            'name_ar' => DB::raw('COALESCE(name_ar, name)'),
            'name_en' => DB::raw('COALESCE(name_en, name)'),
            'status' => 'is_active',
        ]);

        return response()->json($companies->orderBy('name')->orderBy('id')
            ->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString());
    }

    public function show(InsuranceCompany $insurer): JsonResponse
    {
        $pharmacies = $insurer->pharmacies()->orderBy('pharmacies.name_en')->orderBy('pharmacies.id')
            ->get(['pharmacies.id', 'pharmacies.name_ar', 'pharmacies.name_en'])
            ->map(fn ($pharmacy) => $pharmacy->only(['id', 'name_ar', 'name_en']));

        return response()->json(['data' => $insurer->toArray() + ['pharmacies' => $pharmacies]]);
    }

    public function publicIndex(): JsonResponse
    {
        return response()->json(['data' => InsuranceCompany::query()->where('is_active', true)
            ->orderBy('name')->get(['id', 'name', 'name_ar', 'name_en'])]);
    }

    public function store(SaveInsuranceCompanyRequest $request): JsonResponse
    {
        $insurer = $this->companies->save(new InsuranceCompany, $request->validated(), $request->user());

        return response()->json(['data' => $insurer], 201);
    }

    public function update(SaveInsuranceCompanyRequest $request, InsuranceCompany $insurer): JsonResponse
    {
        return response()->json(['data' => $this->companies->save($insurer, $request->validated(), $request->user())]);
    }
}
