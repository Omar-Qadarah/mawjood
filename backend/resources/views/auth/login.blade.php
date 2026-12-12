@php
    $mode = $mode ?? 'login';
    $language = request()->query('lang', $mode === 'home' ? 'ar' : 'en') === 'ar' ? 'ar' : 'en';
    $sessionRole = request()->user() ? \App\Support\PortalAccess::role(request()->user()) : null;
@endphp
<!doctype html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>{{ $language === 'ar' ? 'موجود · تسجيل الدخول' : 'Mawjood · Sign in' }}</title>
    @include('components.favicon')
    @viteReactRefresh
    @vite('src/login.jsx')
</head>
<body>
    <div id="mawjood-admin" data-mode="{{ $mode }}" data-session-role="{{ $sessionRole }}" @if ($mode === 'login') data-login-page="true" @endif
        data-api-base="{{ url('/api/v1') }}" data-csrf-url="{{ url('/sanctum/csrf-cookie') }}"
        data-places='@json(config("jordan"))' data-google-maps-key="{{ config('services.google_maps.browser_key') }}"></div>
</body>
</html>
