<!doctype html>
<html lang="{{ $data['language'] }}" dir="{{ $data['language'] === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
    <meta name="csrf-token" content="{{ $data['csrf'] }}">
    <title>{{ $data['title'] }}</title>
    @if (request()->is('search') && request()->filled('search'))
        <link rel="preconnect" href="https://tile.openstreetmap.org" media="(min-width: 731px)">
    @endif
    @include('components.favicon')
    @unless (Vite::isRunningHot())
        @php($adminApp = request()->is('admin', 'admin/*'))
        <link rel="manifest" href="{{ $adminApp ? '/admin.webmanifest' : '/manifest.webmanifest' }}">
        <link rel="apple-touch-icon" href="/pwa/icon-180.png">
        <meta name="theme-color" content="#0f1211">
        <meta name="apple-mobile-web-app-title" content="{{ $adminApp ? 'موجود (ادمن)' : 'Mawjood' }}">
    @endunless
    <script>
        try {
            const preferences = JSON.parse(localStorage.getItem('mawjood.portal.preferences.v1'));
            if (preferences?.theme === 'dark') document.documentElement.dataset.customerTheme = 'dark';
        } catch {}
    </script>
    @viteReactRefresh
    @vite('src/main.jsx')
    @if (request()->is('medicine-directory') && !Vite::isRunningHot())
        @foreach (['inter-latin', 'cairo-arabic'] as $font)
            <link rel="preload" as="font" media="(max-width: 730px)" type="font/woff2" crossorigin href="{{ Vite::asset('src/css/fonts/'.$font.'.woff2') }}">
        @endforeach
    @endif
    @foreach ($preloads as $file => $rel)
        <link rel="{{ $rel }}" href="{{ asset('build/'.$file) }}" crossorigin @if ($rel === 'preload') as="style" @endif>
    @endforeach
    @if (!empty($dashboardAssets))
        <template id="dashboard-assets">
            @foreach ($dashboardAssets as $file => $rel)
                <link rel="{{ $rel }}" href="{{ asset('build/'.$file) }}" crossorigin @if ($rel === 'preload') as="style" @endif>
            @endforeach
        </template>
        <script>
            {
                const hints = document.getElementById('dashboard-assets');
                if (['slow-2g', '2g', '3g'].includes(navigator.connection?.effectiveType)) {
                    document.head.append(hints.content);
                }
                hints.remove();
            }
        </script>
    @endif
    @if ($data['mode'] === 'home' && !Vite::isRunningHot())
        {{-- Preload only the primary variable fonts for the initial language. --}}
        @foreach ($data['language'] === 'ar' ? ['inter-latin', 'cairo-arabic'] : ['inter-latin'] as $font)
            <link rel="preload" as="font" fetchpriority="low" type="font/woff2" crossorigin href="{{ Vite::asset('src/css/fonts/'.$font.'.woff2') }}">
        @endforeach
    @endif
    @if ($data['mode'] === 'home' && !Vite::isRunningHot())
        <link rel="preload" as="fetch" crossorigin fetchpriority="low" href="{{ $settings['apiBase'] }}/customer/home?shelf=1">
    @endif
    <script type="application/json" id="portal-settings">{!! Js::encode($settings, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) !!}</script>
    <script>
        window.mawjood = { settings: JSON.parse(document.getElementById('portal-settings').textContent), page: {{ Js::from($data) }} };
        document.getElementById('portal-settings').remove();
    </script>
</head>
<body class="{{ $data['bodyClass'] }}">
    <div id="app" style="display: contents" @if ($data['mode'] === 'login') data-login-page="true" @endif></div>
</body>
</html>
