<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>Mawjood · Browse pharmacies</title>
    <link rel="icon" type="image/png" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/customer/PharmacyDirectory.jsx')
</head>
<body>
    <div id="mawjood-directory" data-search-url="{{ route('customer.pharmacies.search', absolute: false) }}"></div>
</body>
</html>
