<?php

namespace App\Http\Middleware;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\InventoryItem;
use App\Models\Pharmacy;
use App\Models\Reservation;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePharmacyOwner
{
    public function handle(Request $request, Closure $next, string $scope = 'pharmacy'): Response
    {
        $user = $request->user();
        abort_unless($user?->is_active && $user->platform_role === PlatformRole::Customer, 403);

        $memberships = $user->memberships()->where('role', MembershipRole::Owner->value)->where('is_active', true);
        if ($scope === 'account') {
            abort_unless($memberships->exists(), 403);

            return $next($request);
        }

        $accountListing = $request->routeIs(
            'api.v1.pharmacy-operations.inventory-items.index',
            'api.v1.pharmacy-operations.reservations.index',
            'api.v1.pharmacy-operations.stock-movements.index',
        ) || ($request->routeIs('api.v1.pharmacy-operations.overview') && $request->boolean('dashboard'));
        if ($accountListing && $request->boolean('all_owned') && ! $request->filled('pharmacy_id')) {
            $ownedIds = $memberships->pluck('pharmacy_id');
            abort_if($ownedIds->isEmpty(), 403);
            $request->attributes->set('owner_pharmacy_ids', $ownedIds);

            return $next($request);
        }

        $item = $request->route('inventoryItem');
        $reservation = $request->route('reservation');
        $pharmacy = $request->route('pharmacy');
        $pharmacyId = match (true) {
            $item instanceof InventoryItem => $item->pharmacy_id,
            $reservation instanceof Reservation => $reservation->pharmacy_id,
            $pharmacy instanceof Pharmacy => $pharmacy->id,
            $item !== null || $reservation !== null || $pharmacy !== null => null,
            default => $request->input('pharmacy_id'),
        };

        abort_unless(filter_var($pharmacyId, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) && $memberships
            ->where('pharmacy_id', $pharmacyId)->exists(), 403);

        return $next($request);
    }
}
