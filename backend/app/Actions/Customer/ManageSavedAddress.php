<?php

namespace App\Actions\Customer;

use App\Enums\PlatformRole;
use App\Models\CustomerAddress;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ManageSavedAddress
{
    public function revision(?CustomerAddress $address): string
    {
        return hash('sha256', json_encode($address?->only(['city', 'street', 'building', 'latitude', 'longitude']), JSON_THROW_ON_ERROR));
    }

    public function delete(Request $request): void
    {
        DB::transaction(function () use ($request): void {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active && $user->anonymized_at === null
                && $user->platform_role === PlatformRole::Customer, 403);

            $this->checkRevision($request, $user);
            $user->savedAddress()->delete();
        });
    }

    public function save(Request $request, array $address): CustomerAddress
    {
        return DB::transaction(function () use ($request, $address) {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($user->is_active && $user->anonymized_at === null && $user->platform_role === PlatformRole::Customer, 403);

            $this->checkRevision($request, $user);

            return $user->savedAddress()->updateOrCreate([], $address)->refresh();
        });
    }

    private function checkRevision(Request $request, User $user): void
    {
        if ($request->has('revision')) {
            abort_if($request->input('revision') !== $this->revision($user->savedAddress()->first()), 409, 'Address changed. Reopen the form.');
        }
    }
}
