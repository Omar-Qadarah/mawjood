@php
    $searchPage = request()->routeIs('customer.reserve') && !request()->filled('reservation')
        && !(request()->filled('pharmacy') && request()->filled('listing'));
    $language = $searchPage && request()->query('lang') !== 'en' ? 'ar' : 'en';
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $language === 'ar' ? 'موجود · البحث عن الأدوية' : 'Mawjood · Reserve medicine' }}</title>
    <link rel="icon" type="image/png" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/customer/ReservationPage.jsx')
</head>
<body @class(['customer-search-shell' => $searchPage])>
    @if ($searchPage)
        @include('customer.site-header')
    @endif
    <div id="mawjood-reserve" data-api-base="{{ url('/api/v1') }}"
        data-csrf-url="{{ url('/sanctum/csrf-cookie') }}"
        data-package-image="{{ asset('images/customer/medicine-package.svg') }}"></div>
    @if ($searchPage)
        @include('customer.site-footer')
    @endif
</body>
</html>
