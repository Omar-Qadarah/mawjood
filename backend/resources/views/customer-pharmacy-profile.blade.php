<!DOCTYPE html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $profile['name'] }} · Mawjood</title>
    <link rel="icon" type="image/png" href="{{ asset('mawjood-tab.png') }}">
    @viteReactRefresh
    @vite('resources/js/customer/PharmacyProfile.jsx')
</head>
<body>
    <x-customer.site-header />
    <div id="mawjood-pharmacy-profile" data-profile="{{ json_encode($profile, JSON_THROW_ON_ERROR) }}"
        data-medicine-url="{{ $medicineUrl }}"
        data-api-base="{{ url('/api/v1') }}"
        data-csrf-url="{{ url('/sanctum/csrf-cookie') }}"
        data-package-image="{{ asset('images/customer/medicine-package.svg') }}"
        data-prescription-url="{{ route('customer.prescription', ['lang' => $language], absolute: false) }}"
        data-search-url="{{ route('customer.reserve', absolute: false) }}"
        data-directory-url="{{ route('customer.pharmacies', ['lang' => $language], absolute: false) }}"></div>
    @if ($photoCredit['generated'] ?? false)
        <p class="pharmacy-profile-credit">
            <small>{{ $language === 'ar' ? 'صورة توضيحية للواجهة مولّدة بالذكاء الاصطناعي · للعرض التجريبي فقط' : 'AI-generated storefront illustration · Demo only' }}</small>
        </p>
    @elseif ($photoCredit)
        <p class="pharmacy-profile-credit">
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
        </p>
    @endif
    <x-customer.site-footer :language="$language" />
</body>
</html>
