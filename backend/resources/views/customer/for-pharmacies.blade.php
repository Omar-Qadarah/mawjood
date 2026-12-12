@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
    $arabic = $language === 'ar';
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $arabic ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $arabic ? 'انضم بصيدليتك · موجود' : 'For pharmacies · Mawjood' }}</title>
    @include('components.favicon')
    @viteReactRefresh
    @vite('resources/js/customer/PharmacyPartnerPage.jsx')
</head>
<body class="customer-partner">
    <x-customer.site-header />
    <div id="mawjood-pharmacy-partner" data-language="{{ $language }}"
        data-photo="{{ asset('images/customer/pharmacy-partner-pickup.jpg') }}"
        data-signup="{{ route('customer.signup', ['from' => 'owner', 'lang' => $language], absolute: false) }}"></div>
</body>
</html>
