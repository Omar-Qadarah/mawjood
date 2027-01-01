<?php

namespace App\Http\Controllers;

use App\Support\PageAssets;
use App\Support\LocalDirectoryImages;
use App\Support\PortalAccess;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class BrowserPageController extends Controller
{
    public function __invoke(Request $request, array $details = []): Response
    {
        $path = '/'.trim($request->getPathInfo(), '/');
        $mode = match ($path) {
            '/' => 'home',
            '/login', '/admin/login' => 'login',
            '/signup' => 'register',
            '/forgot-password', '/admin/forgot-password' => 'recover',
            '/reset-password', '/admin/reset-password' => 'reset',
            default => null,
        };
        $language = $mode && $mode !== 'home'
            ? ($request->query('lang') === 'ar' ? 'ar' : 'en')
            : ($request->query('lang') === 'en' ? 'en' : 'ar');
        $arabic = $language === 'ar';
        $governorate = $request->query('governorate');
        $page = match ($path) {
            '/about' => ['customer-information', $arabic ? 'عن موجود · موجود' : 'About Mawjood · Mawjood'],
            '/for-pharmacies' => ['customer-partner', $arabic ? 'انضم بصيدليتك · موجود' : 'For pharmacies · Mawjood'],
            '/favorites' => ['customer-favorites-shell', $arabic ? 'موجود · المفضلة' : 'Mawjood · Favorites'],
            '/pharmacy-directory' => ['pharmacy-directory-shell', $arabic ? 'موجود · دليل الصيدليات' : 'Mawjood · Pharmacies'],
            '/owner' => ['portal', 'موجود · اليوم'],
            '/admin/login' => ['', $arabic ? 'موجود · دخول الإدارة' : 'Mawjood · Admin sign in'],
            '/admin' => ['portal', 'موجود · لوحة الإدارة'],
            default => $mode ? ['', $arabic ? 'موجود · تسجيل الدخول' : 'Mawjood · Sign in']
                : (isset($details['profile']) ? ['', $details['profile']['name'].' · Mawjood'] : $this->reservation($request)),
        };

        $user = $request->user();
        $role = $user ? ($request->attributes->get('customerPageRole') ?? PortalAccess::role($user)) : null;
        $avatarRoute = match ($role) {
            'admin' => 'api.v1.admin.profile.avatar',
            'owner' => 'api.v1.pharmacy-operations.profile.avatar',
            'customer' => 'api.v1.customer.profile.avatar',
            default => null,
        };
        $data = [
            'language' => $language,
            'mode' => $mode,
            'bodyClass' => $page[0],
            'title' => $page[1],
            'role' => $role,
            'accountId' => $role ? (string) $user->id : null,
            'name' => $role ? $user->name : null,
            'initials' => $role === 'customer' ? str($user->name)->squish()->explode(' ')->take(2)
                ->map(fn (string $word) => str($word)->substr(0, 1)->upper())->implode('') : null,
            'avatar' => $avatarRoute && $user->avatar_path
                ? route($avatarRoute, ['v' => hash('sha256', $user->avatar_path)], absolute: false) : null,
            'csrf' => csrf_token(),
            'logout' => route('logout', ['lang' => $language]),
            'governorate' => is_string($governorate) && array_key_exists($governorate, config('jordan')) ? $governorate : '',
        ] + $details;

        $headers = [
            'Cache-Control' => 'private, no-store',
            'Vary' => 'X-Mawjood-Page',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'strict-origin-when-cross-origin',
            'X-Frame-Options' => 'SAMEORIGIN',
            'Content-Security-Policy' => "frame-ancestors 'self'",
        ];
        if ($request->header('X-Mawjood-Page') === '1') {
            return response($data, 200, $headers);
        }

        $pending = $request->routeIs('login') && $request->query('google') === 'link'
            ? $request->session()->get('google_link') : null;
        $settings = [
            'googleLink' => $pending && $pending['expires'] > time()
                ? ['email' => $pending['email'], 'token' => $pending['token']] : null,
            'googleLogin' => filled(config('services.google.client_id')) && filled(config('services.google.client_secret')),
            'pushKey' => $role ? (\App\Support\PushKeys::read()['publicKey'] ?? null) : null,
            'apiBase' => url('/api/v1'),
            'errorPages' => config('error_pages.'.$language),
            'csrfUrl' => url('/sanctum/csrf-cookie'),
            'loginUrl' => route('login'),
            'adminLoginUrl' => route('admin.login'),
            'logoutUrl' => route('api.v1.auth.logout'),
            'places' => config('jordan'),
            'googleMapsKey' => config('services.google_maps.browser_key'),
            'publicImages' => config('services.public_images'),
            'directoryImages' => LocalDirectoryImages::settings($request),
            'packageImage' => asset('images/customer/medicine-package.svg'),
            'photo' => asset('images/customer/pharmacy-partner-pickup.jpg'),
        ];

        if (in_array($role, ['customer', 'owner'], true)) {
            $settings['accountDrafts'] = \App\Models\AccountDraft::forPage($user, $role);
        }

        [$preloads, $settings['navigationAssets'], $dashboardAssets] = PageAssets::navigation($path);

        return response()->view('app', compact('data', 'settings', 'preloads', 'dashboardAssets') + $details, 200, $headers);
    }

    private function reservation(Request $request): array
    {
        $reservePage = $request->routeIs('customer.reserve');
        $directoryPage = $request->routeIs('customer.medicine-directory');
        $searchPage = $request->routeIs('customer.search') || $directoryPage || ($reservePage && !$request->filled('reservation')
            && !($request->filled('pharmacy') && $request->filled('listing')));
        $bookingPage = $reservePage && ! $searchPage;
        $prescriptionPage = $request->routeIs('customer.prescription');
        $profilePage = $request->routeIs('customer.profile');
        $historyPage = $request->routeIs('customer.reservations');
        $draftPage = $bookingPage && ! $request->filled('reservation') && $request->query('draft') === '1';
        $language = $request->query('lang') !== 'en' ? 'ar' : 'en';
        $title = match (true) {
            $directoryPage => $language === 'ar' ? 'موجود · دليل الأدوية' : 'Mawjood · Medicine directory',
            $profilePage && $request->query('section') === 'settings' => $language === 'ar' ? 'موجود · الإعدادات' : 'Mawjood · Settings',
            $profilePage => $language === 'ar' ? 'موجود · ملفي الشخصي' : 'Mawjood · My profile',
            $historyPage && $request->filled('reservation') => $language === 'ar' ? 'موجود · تفاصيل الحجز' : 'Mawjood · Reservation details',
            $historyPage => $language === 'ar' ? 'موجود · حجوزاتي' : 'Mawjood · My reservations',
            $prescriptionPage => $language === 'ar' ? 'موجود · قراءة الوصفة الطبية' : 'Mawjood · Read prescription',
            $draftPage => $language === 'ar' ? 'موجود · مسودة الحجز' : 'Mawjood · Reservation draft',
            $bookingPage && $request->filled('reservation') => $language === 'ar' ? 'موجود · تفاصيل الحجز' : 'Mawjood · Reservation details',
            default => $language === 'ar' ? 'موجود · البحث عن الأدوية' : 'Mawjood · Reserve medicine',
        };

        return [match (true) {
            $searchPage => 'customer-search-shell',
            $prescriptionPage => 'customer-prescription-page',
            $profilePage => 'customer-profile-shell',
            $historyPage => 'customer-reservation-history-shell',
            default => 'customer-booking-shell',
        }, $title];
    }
}
