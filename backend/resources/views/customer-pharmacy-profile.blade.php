<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $profile['name'] }} · Mawjood</title>
    <link rel="icon" type="image/png" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/customer/PharmacyProfile.jsx')
</head>
<body>
    <div id="mawjood-pharmacy-profile" data-profile="{{ json_encode($profile, JSON_THROW_ON_ERROR) }}"
        data-medicine-url="{{ $medicineUrl }}"></div>
    @if ($photoCredit)
        <footer class="reservation-page pharmacy-profile">
            <small><a href="{{ $photoCredit['source'] }}">Storefront photo © Grab and KartaView Contributors</a>
                · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></small>
        </footer>
    @endif
</body>
</html>
