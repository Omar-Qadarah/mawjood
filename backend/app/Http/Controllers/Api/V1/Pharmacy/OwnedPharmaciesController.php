<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Models\ReviewRequest;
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
            ->get(['id', 'name_en', 'name_ar', 'city', 'governorate', 'status']);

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

        $query->select(['id', 'name_ar', 'name_en', 'license_no', 'city', 'governorate', 'status', 'address', 'profile_photo_path'])
            ->addSelect(['review_status' => ReviewRequest::query()->select('status')->whereColumn('pharmacy_id', 'pharmacies.id')
                ->whereIn('type', [ReviewRequest::REGISTRATION, ReviewRequest::UPDATE])->latest('id')->limit(1)]);

        $pharmacies = AdminTableSort::apply($request, $query, [
            'name' => 'name_en', 'license' => 'license_no', 'city' => 'city', 'status' => 'status',
        ])->latest()->orderByDesc('id')->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString();
        $pharmacies->through(fn (Pharmacy $site) => $site->toArray() + ['profile_photo_url' => $site->photoUrl('profile')]);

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
