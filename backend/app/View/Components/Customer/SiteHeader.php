<?php

namespace App\View\Components\Customer;

use App\Support\PortalAccess;
use Illuminate\Contracts\View\View;
use Illuminate\View\Component;

class SiteHeader extends Component
{
    public function render(): View
    {
        $request = request();
        $user = $request->user();
        $role = $user ? PortalAccess::role($user) : null;
        $avatarRoute = match ($role) {
            'admin' => 'api.v1.admin.profile.avatar',
            'owner' => 'api.v1.pharmacy-operations.profile.avatar',
            default => null,
        };
        $language = $request->query('lang') === 'en' ? 'en' : 'ar';

        return view('components.customer.site-header', [
            'language' => $language,
            'role' => $role,
            'accountName' => $role ? $user->name : null,
            'avatarUrl' => $avatarRoute && $user->avatar_path
                ? route($avatarRoute, ['v' => hash('sha256', $user->avatar_path)], absolute: false)
                : null,
        ]);
    }
}
