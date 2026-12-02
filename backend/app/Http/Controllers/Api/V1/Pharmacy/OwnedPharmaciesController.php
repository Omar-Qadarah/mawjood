<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Validation\Rule;

class OwnedPharmaciesController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $pharmacies = $this->owned($request)->orderBy('name_en')->orderBy('id')
            ->get(['id', 'name_en', 'city', 'governorate', 'status']);

        if ($pharmacies->isEmpty()) {
            return response()->json(['message' => 'This account has no active pharmacy owner memberships.', 'code' => 'no_owned_pharmacies'], 403);
        }

        return response()->json(['data' => $pharmacies]);
    }

    public function directory(Request $request): AnonymousResourceCollection
    {
        $owned = $this->owned($request);
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', Rule::enum(PharmacyStatus::class)],
            'governorate' => ['sometimes', Rule::in(array_keys(config('jordan')))],
        ]);

        $query = $owned->searchDirectory($filters['search'] ?? null)
            ->when($filters['status'] ?? null, fn (Builder $sites, string $status) => $sites->where('status', $status))
            ->when($filters['governorate'] ?? null, fn (Builder $sites, string $governorate) => $sites->where('governorate', $governorate));

        $pharmacies = AdminTableSort::apply($request, $query, [
            'name' => 'name_en', 'license' => 'license_no', 'city' => 'city', 'status' => 'status',
        ])->latest()->orderByDesc('id')->paginate(AdminPageSize::fromRequest($request, 20), [
            'id', 'name_ar', 'name_en', 'license_no', 'city', 'governorate', 'status',
        ])->withQueryString();

        return JsonResource::collection($pharmacies);
    }

    private function owned(Request $request): Builder
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403, 'An active pharmacy owner account is required.');

        return Pharmacy::query()->whereHas('memberships', fn (Builder $memberships) => $memberships
            ->where('user_id', $user->id)
            ->where('role', MembershipRole::Owner->value)
            ->where('is_active', true));
    }
}
