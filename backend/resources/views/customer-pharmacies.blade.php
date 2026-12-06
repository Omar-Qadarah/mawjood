@php
    $language = request()->query('lang') === 'en' ? 'en' : 'ar';
@endphp
<!DOCTYPE html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>{{ $language === 'ar' ? 'موجود · تصفّح الصيدليات' : 'Mawjood · Browse pharmacies' }}</title>
    <link rel="icon" type="image/png" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/customer/PharmacyDirectory.jsx')
</head>
<body>
    <x-customer.site-header />
    <div id="mawjood-directory" data-search-url="{{ route('customer.pharmacies.search', ['lang' => $language], absolute: false) }}"
        data-api-base="{{ url('/api/v1') }}"
        data-places="{{ json_encode(array_keys(config('jordan')), JSON_THROW_ON_ERROR) }}"></div>
    <x-customer.site-footer :language="$language" />
</body>
</html>
