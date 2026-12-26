<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\CustomerAddress;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class CustomerAddressController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);

        $address = $user->savedAddress()->first();

        return response()->json(['data' => $address, 'revision' => $this->revision($address)], headers: ['Cache-Control' => 'private, no-store']);
    }

    private function revision(?CustomerAddress $address): string
    {
        return hash('sha256', json_encode($address?->only(['city', 'street', 'building', 'latitude', 'longitude']), JSON_THROW_ON_ERROR));
    }

    private function checkRevision(Request $request, User $user): void
    {
        if ($request->has('revision')) {
            abort_if($request->input('revision') !== $this->revision($user->savedAddress()->first()), 409, 'Address changed. Reopen the form.');
        }
    }

    public function destroy(Request $request): JsonResponse
    {
        DB::transaction(function () use ($request): void {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active && $user->anonymized_at === null
                && $user->platform_role === PlatformRole::Customer, 403);

            $this->checkRevision($request, $user);
            $user->savedAddress()->delete();
        });

        return response()->json(['data' => null], headers: ['Cache-Control' => 'private, no-store']);
    }

    public function update(Request $request): JsonResponse
    {
        abort_unless($request->user()->is_active && $request->user()->platform_role === PlatformRole::Customer, 403);

        $address = $request->validate([
            'city' => ['required', 'string', 'max:100'],
            'street' => ['required', 'string', 'max:150'],
            'building' => ['required', 'string', 'max:100'],
            'latitude' => ['required', 'numeric', 'between:29,33.5'],
            'longitude' => ['required', 'numeric', 'between:34.9,39.4'],
        ]);

        $saved = DB::transaction(function () use ($request, $address) {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active && $user->anonymized_at === null && $user->platform_role === PlatformRole::Customer, 403);

            $this->checkRevision($request, $user);

            return $user->savedAddress()->updateOrCreate([], $address)->refresh();
        });

        return response()->json(['data' => $saved], headers: ['Cache-Control' => 'private, no-store']);
    }
}
