<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Customer\ManageSavedAddress;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerAddressController extends Controller
{
    public function __construct(
        private readonly ManageSavedAddress $addresses,
    ) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);

        $address = $user->savedAddress()->first();

        return response()->json(['data' => $address, 'revision' => $this->addresses->revision($address)], headers: ['Cache-Control' => 'private, no-store']);
    }

    public function destroy(Request $request): JsonResponse
    {
        $this->addresses->delete($request);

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

        $saved = $this->addresses->save($request, $address);

        return response()->json(['data' => $saved], headers: ['Cache-Control' => 'private, no-store']);
    }
}
