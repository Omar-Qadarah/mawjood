<!doctype html>
<html lang="{{ $language }}" dir="{{ $language === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">
    <title>{{ $code }} · {{ $copy[$code][0] }} · {{ $copy['brand'] }}</title>
    @include('components.favicon')
    <script>
        try {
            if (JSON.parse(localStorage.getItem('mawjood.portal.preferences.v1'))?.theme === 'dark') {
                document.documentElement.dataset.customerTheme = 'dark';
            }
        } catch {}
    </script>
    <link rel="stylesheet" href="{{ asset('css/error-page.css') }}">
</head>
<body style="margin:0">
    <main class="mw-error" data-code="{{ $code }}">
        <div class="mw-error-bar">
            <a class="mw-error-brand" href="/?lang={{ $language }}">
                <img src="{{ asset('images/customer/mawjood-favicon.svg') }}" width="36" height="36" alt="">
                {{ $copy['brand'] }}
            </a>
            @if (request()->isMethod('GET'))
                <a class="mw-error-lang" href="{{ request()->fullUrlWithQuery(['lang' => $language === 'ar' ? 'en' : 'ar']) }}">
                    {{ $language === 'ar' ? 'English' : 'العربية' }}
                </a>
            @endif
        </div>
        <div class="mw-error-content">
            <div class="mw-error-art" aria-hidden="true" dir="ltr">{{ $code[0] }}<span></span>{{ $code[2] }}</div>
            <h1><span class="mw-error-sr">{{ $code }} · </span>{{ $copy[$code][0] }}</h1>
            <p>{{ $copy[$code][1] }}</p>
            <div class="mw-error-actions">
                @if ($code === '500' && request()->isMethod('GET'))
                    <a href="">{{ $copy['retry'] }}</a>
                @endif
                <a href="/?lang={{ $language }}">{{ $copy['home'] }}</a>
                @if ($code === '404')
                    <a href="/search?lang={{ $language }}">{{ $copy['search'] }}</a>
                @endif
            </div>
        </div>
    </main>
</body>
</html>
