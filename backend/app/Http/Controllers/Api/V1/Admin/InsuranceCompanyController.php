<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\SaveInsuranceCompanyRequest;
use App\Models\InsuranceCompany;
use App\Models\User;
use App\Support\AuditActivity;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InsuranceCompanyController extends Controller
{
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
        $insurer = $this->save(new InsuranceCompany, $request->validated(), $request->user());

        return response()->json(['data' => $insurer], 201);
    }

    public function update(SaveInsuranceCompanyRequest $request, InsuranceCompany $insurer): JsonResponse
    {
        return response()->json(['data' => $this->save($insurer, $request->validated(), $request->user())]);
    }

    private function save(InsuranceCompany $insurer, array $fields, User $actor): InsuranceCompany
    {
        try {
            return DB::transaction(function () use ($insurer, $fields, $actor): InsuranceCompany {
                if ($insurer->exists) {
                    $insurer = InsuranceCompany::query()->lockForUpdate()->findOrFail($insurer->getKey());
                }
                $previous = $insurer->exists ? AuditActivity::snapshot($insurer) : null;
                if (isset($fields['name_ar'], $fields['name_en'])) {
                    $canonical = preg_match('/\p{Arabic}/u', $insurer->name ?? '') ? 'name_ar' : 'name_en';
                    $fields['name'] = $fields[$canonical];
                } elseif (isset($fields['name']) && ($insurer->name_ar || $insurer->name_en)) {
                    $language = preg_match('/\p{Arabic}/u', $fields['name']) ? 'name_ar' : 'name_en';
                    $fields[$language] = $fields['name'];
                }

                $insurer->fill($fields)->save();
                $insurer->refresh();
                AuditActivity::record($actor, $insurer, $previous === null ? 'insurance_company.created' : 'insurance_company.updated',
                    $previous, AuditActivity::snapshot($insurer));

                return $insurer;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['name' => 'An insurance company is already registered under this name.']);
        }
    }
}
