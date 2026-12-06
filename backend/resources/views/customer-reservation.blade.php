@php
    $searchPage = request()->routeIs('customer.reserve') && !request()->filled('reservation')
        && !(request()->filled('pharmacy') && request()->filled('listing'));
    $prescriptionPage = request()->routeIs('customer.prescription');
    $profilePage = request()->routeIs('customer.profile');
    $historyPage = request()->routeIs('customer.reservations');
    $showNavigation = $searchPage || $prescriptionPage || $profilePage || $historyPage;
    $language = $showNavigation && request()->query('lang') !== 'en' ? 'ar' : 'en';
    $title = match (true) {
        $profilePage && request()->query('section') === 'settings' => $language === 'ar' ? 'موجود · الإعدادات' : 'Mawjood · Settings',
        $profilePage => $language === 'ar' ? 'موجود · ملفي الشخصي' : 'Mawjood · My profile',
        $historyPage => $language === 'ar' ? 'موجود · حجوزاتي' : 'Mawjood · My reservations',
        $prescriptionPage => $language === 'ar' ? 'موجود · قراءة الوصفة الطبية' : 'Mawjood · Read prescription',
        default => $language === 'ar' ? 'موجود · البحث عن الأدوية' : 'Mawjood · Reserve medicine',
    };
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
    <link rel="icon" type="image/png" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/customer/ReservationPage.jsx')
</head>
<body @class(['customer-search-shell' => $searchPage, 'customer-prescription-page' => $prescriptionPage, 'customer-profile-shell' => $profilePage, 'customer-reservation-history-shell' => $historyPage])>
    @if ($showNavigation)
        <x-customer.site-header />
    @endif
    <div id="mawjood-reserve" data-api-base="{{ url('/api/v1') }}"
        data-csrf-url="{{ url('/sanctum/csrf-cookie') }}"
        @if ($searchPage)
            data-places="{{ json_encode(config('jordan'), JSON_THROW_ON_ERROR) }}"
            data-prescription-url="{{ route('customer.prescription', ['lang' => $language], absolute: false) }}"
        @endif
        data-package-image="{{ asset('images/customer/medicine-package.svg') }}"></div>
    @if ($showNavigation)
        <x-customer.site-footer :language="$language" />
    @endif
</body>
</html>
