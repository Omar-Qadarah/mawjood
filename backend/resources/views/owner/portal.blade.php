<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>موجود · اليوم</title>
    @include('components.favicon')
    @viteReactRefresh
    @vite('src/main.jsx')
</head>
<body style="margin: 0">
    <div id="mawjood-owner" data-api-base="{{ url('/api/v1') }}" data-login-url="{{ route('login') }}" data-places='@json(config("jordan"))'
        data-google-maps-key="{{ config('services.google_maps.browser_key') }}"></div>
</body>
</html>

