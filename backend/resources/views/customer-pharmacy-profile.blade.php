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
    @if ($sampleOpeningHours ?? false)
        <p class="reservation-page pharmacy-profile" role="note">Sample opening hours · Demo only</p>
    @endif
    <div id="mawjood-pharmacy-profile" data-profile="{{ json_encode($profile, JSON_THROW_ON_ERROR) }}"
        data-medicine-url="{{ $medicineUrl }}"></div>
    @if ($photoCredit['generated'] ?? false)
        <footer class="reservation-page pharmacy-profile">
            <small>AI-generated storefront illustration · Demo only</small>
        </footer>
    @elseif ($photoCredit)
        <footer class="reservation-page pharmacy-profile">
            <small>
                <a href="{{ $photoCredit['source'] }}">Storefront photo</a>
                @if ($photoCredit['author_url'] ?? null)
                    by <a href="{{ $photoCredit['author_url'] }}">{{ $photoCredit['credit'] }}</a>
                @else
                    {{ $photoCredit['credit'] ?? '© Grab and KartaView Contributors' }}
                @endif
                @if ($photoCredit['demo_only'] ?? false)
                    · Demo image
                @else
                    · <a href="{{ $photoCredit['license'] ?? 'https://creativecommons.org/licenses/by-sa/4.0/' }}">CC BY-SA 4.0</a>
                @endif
            </small>
        </footer>
    @endif
</body>
</html>
