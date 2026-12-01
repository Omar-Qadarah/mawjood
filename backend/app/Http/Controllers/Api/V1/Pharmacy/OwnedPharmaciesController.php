<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnedPharmaciesController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403, 'An active pharmacy owner account is required.');

        $pharmacies = Pharmacy::query()
            ->whereHas('memberships', fn (Builder $memberships) => $memberships
                ->where('user_id', $user->id)
                ->where('role', MembershipRole::Owner->value)
                ->where('is_active', true))
            ->orderBy('name_en')->orderBy('id')
            ->get(['id', 'name_en', 'city', 'governorate', 'status']);

        abort_if($pharmacies->isEmpty(), 403, 'This account has no active pharmacy owner memberships.');

        return response()->json(['data' => $pharmacies]);
    }
}
