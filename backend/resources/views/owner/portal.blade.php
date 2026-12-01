<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Mawjood · Pharmacy owner</title>
    <link rel="icon" type="image/png" sizes="32x32" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/owner/main.jsx')
</head>
<body>
    <div id="mawjood-owner"
        data-api-base="{{ url('/api/v1') }}"
        data-csrf-url="{{ url('/sanctum/csrf-cookie') }}"
        data-places="{{ json_encode(config('jordan'), JSON_THROW_ON_ERROR) }}"></div>
</body>
</html>
