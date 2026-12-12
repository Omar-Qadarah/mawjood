<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>موجود · {{ request()->query('section', 'dashboard') === 'dashboard' ? 'لوحة المعلومات' : 'لوحة الإدارة' }}</title>
    @include('components.favicon')
    @viteReactRefresh
    @vite('src/admin.jsx')
</head>
<body style="margin: 0">
    <div id="mawjood-admin"
        data-api-base="{{ url('/api/v1') }}"
        data-google-maps-key="{{ config('services.google_maps.browser_key') }}"
        data-places='@json(config("jordan"))'
        data-login-url="{{ route('login') }}"
        data-logout-url="{{ route('api.v1.auth.logout') }}"
        data-account-name="{{ auth()->user()->name }}"
        data-account-avatar="{{ auth()->user()->avatar_path ? route('api.v1.admin.profile.avatar') : '' }}"></div>
</body>
</html>
