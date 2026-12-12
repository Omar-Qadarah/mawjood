@php
    $reservePage = request()->routeIs('customer.reserve');
    $directoryPage = request()->routeIs('customer.medicine-directory');
    $searchPage = request()->routeIs('customer.search') || $directoryPage || ($reservePage && !request()->filled('reservation')
        && !(request()->filled('pharmacy') && request()->filled('listing')));
    $bookingPage = $reservePage && ! $searchPage;
    $prescriptionPage = request()->routeIs('customer.prescription');
    $profilePage = request()->routeIs('customer.profile');
    $historyPage = request()->routeIs('customer.reservations');
    $showNavigation = $reservePage || $searchPage || $prescriptionPage || $profilePage || $historyPage;
    $draftPage = $bookingPage && ! request()->filled('reservation') && request()->query('draft') === '1';
    $language = $showNavigation && request()->query('lang') !== 'en' ? 'ar' : 'en';
    $title = match (true) {
        $directoryPage => $language === 'ar' ? 'موجود · دليل الأدوية' : 'Mawjood · Medicine directory',
        $profilePage && request()->query('section') === 'settings' => $language === 'ar' ? 'موجود · الإعدادات' : 'Mawjood · Settings',
        $profilePage => $language === 'ar' ? 'موجود · ملفي الشخصي' : 'Mawjood · My profile',
        $historyPage && request()->filled('reservation') => $language === 'ar' ? 'موجود · تفاصيل الحجز' : 'Mawjood · Reservation details',
        $historyPage => $language === 'ar' ? 'موجود · حجوزاتي' : 'Mawjood · My reservations',
        $prescriptionPage => $language === 'ar' ? 'موجود · قراءة الوصفة الطبية' : 'Mawjood · Read prescription',
        $draftPage => $language === 'ar' ? 'موجود · مسودة الحجز' : 'Mawjood · Reservation draft',
        $bookingPage && request()->filled('reservation') => $language === 'ar' ? 'موجود · تفاصيل الحجز' : 'Mawjood · Reservation details',
        default => $language === 'ar' ? 'موجود · البحث عن الأدوية' : 'Mawjood · Reserve medicine',
    };
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
    @include('components.favicon')
    @viteReactRefresh
    @vite([request()->routeIs('customer.search') ? 'resources/js/customer/CustomerSearchPage.jsx' : 'resources/js/customer/ReservationPage.jsx', 'resources/js/customer/booking-theme.css'])
</head>
<body @class(['customer-search-shell' => $searchPage, 'customer-prescription-page' => $prescriptionPage, 'customer-profile-shell' => $profilePage, 'customer-reservation-history-shell' => $historyPage, 'customer-booking-shell' => $bookingPage])>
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
    @if ($showNavigation && ! $searchPage && ! $historyPage)
        <x-customer.site-footer :language="$language" />
    @endif
</body>
</html>
