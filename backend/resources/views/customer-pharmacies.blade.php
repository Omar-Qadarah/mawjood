@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $governorate = request()->query('governorate');
    $governorate = is_string($governorate) && array_key_exists($governorate, config('jordan')) ? $governorate : '';
@endphp
<!DOCTYPE html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>{{ $language === 'ar' ? 'موجود · دليل الصيدليات' : 'Mawjood · Pharmacies' }}</title>
    @include('components.favicon')
    @viteReactRefresh
    @vite(['resources/js/customer/PharmacyDirectory.jsx', 'resources/js/customer/booking-theme.css'])
</head>
<body class="pharmacy-directory-shell">
    <x-customer.site-header />
    <div id="mawjood-directory" data-search-url="{{ route('customer.pharmacies.search', ['lang' => $language], absolute: false) }}"
        data-api-base="{{ url('/api/v1') }}"
        data-governorate="{{ $governorate }}"></div>
</body>
</html>
