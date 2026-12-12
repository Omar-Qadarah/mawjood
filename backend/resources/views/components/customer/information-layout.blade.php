@props(['language', 'title', 'section' => null])
@php
    $arabic = $language === 'ar';
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $arabic ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }} · {{ $arabic ? 'موجود' : 'Mawjood' }}</title>
    @include('components.favicon')
    @vite(['resources/js/customer/information.css', 'resources/js/customer/site.css', 'resources/js/customer/booking-theme.css'])
</head>
<body class="customer-information">
    <x-customer.site-header />
    <main class="information-wrap">
        @if ($section)
            <nav class="information-crumb" aria-label="{{ $arabic ? 'مسار الصفحة' : 'Breadcrumb' }}">
                <a href="{{ route('customer.home', ['lang' => $language]) }}">{{ $arabic ? 'الرئيسية' : 'Home' }}</a>
                <span aria-hidden="true">›</span><span aria-current="page">{{ $section }}</span>
            </nav>
        @endif
        {{ $slot }}
    </main>
    <x-customer.site-footer :language="$language" />
</body>
</html>
