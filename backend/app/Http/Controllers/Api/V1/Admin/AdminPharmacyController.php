<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\RecordPharmacyActivityAction;
use App\Actions\Pharmacy\SavePharmacyAction;
use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StorePharmacyRequest;
use App\Http\Requests\Api\V1\Admin\UpdatePharmacyRequest;
use App\Http\Resources\Api\V1\Admin\AdminPharmacyResource;
use App\Models\Pharmacy;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AdminPharmacyController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'name' => ['sometimes', 'string', 'max:100'],
            'governorate' => ['sometimes', Rule::in(array_keys(config('jordan')))],
            'city' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', Rule::enum(PharmacyStatus::class)],
        ]);

        $pharmacies = Pharmacy::query()
            ->withCount('memberships')
            ->when(isset($filters['name']), function ($query) use ($filters): void {
                $pattern = '%'.strtr($filters['name'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
                $query->where(fn ($names) => $names->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]));
            })
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name_ar', 'like', "%{$search}%")
                        ->orWhere('name_en', 'like', "%{$search}%")
                        ->orWhere('license_no', 'like', "%{$search}%")
                        ->orWhere('city', 'like', "%{$search}%")
                        ->orWhere('governorate', 'like', "%{$search}%");
                });
            })
            ->when($filters['governorate'] ?? null, fn ($query, string $governorate) => $query->where('governorate', $governorate))
            ->when($filters['city'] ?? null, fn($query, string $city) => $query->where('city', $city))
            ->when($filters['status'] ?? null, fn($query, string $status) => $query->where('status', $status));

        $pharmacies = AdminTableSort::apply($request, $pharmacies, [
            'name' => 'name_en', 'license' => 'license_no', 'city' => 'city', 'status' => 'status', 'members' => 'memberships_count',
        ])->latest()->orderByDesc('id')->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString();

        return AdminPharmacyResource::collection($pharmacies);
    }

    public function store(StorePharmacyRequest $request, SavePharmacyAction $action): JsonResponse
    {
        $pharmacy = $action->execute(new Pharmacy(), $request->validated(), $request->user())->loadCount('memberships');

        return AdminPharmacyResource::make($pharmacy)
            ->response()
            ->setStatusCode(201);
    }

    public function show(Pharmacy $pharmacy): AdminPharmacyResource
    {
        return AdminPharmacyResource::make($pharmacy->loadCount('memberships')->load('memberships.user'));
    }

    public function update(
        UpdatePharmacyRequest $request,
        Pharmacy $pharmacy,
        SavePharmacyAction $action
    ): AdminPharmacyResource {
        return AdminPharmacyResource::make(
            $action->execute($pharmacy, $request->validated(), $request->user())->loadCount('memberships')
        );
    }

    public function destroy(Request $request, Pharmacy $pharmacy, RecordPharmacyActivityAction $activity): JsonResponse
    {
        try {
            DB::transaction(function () use ($request, $pharmacy, $activity): void {
                $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
                $pharmacy->delete();
                $activity->execute($request->user(), $pharmacy, 'pharmacy.deleted', [
                    'name_en' => $pharmacy->name_en,
                    'status' => $pharmacy->status->value,
                ]);
            });
        } catch (QueryException $exception) {
            if ((int) ($exception->errorInfo[1] ?? 0) !== 1451) {
                throw $exception;
            }

            abort(409, 'This pharmacy has memberships or operational records. Suspend it to preserve them.');
        }

        return response()->json(['message' => 'Pharmacy deleted.']);
    }
}
