<!doctype html>
<html lang="{{ $data['language'] }}" dir="{{ $data['language'] === 'ar' ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
    <meta name="csrf-token" content="{{ $data['csrf'] }}">
    <title>{{ $data['title'] }}</title>
    @include('components.favicon')
    <script>
        window.mawjood = { settings: {{ Js::from($settings) }}, page: {{ Js::from($data) }} };
        try {
            const preferences = JSON.parse(localStorage.getItem('mawjood.portal.preferences.v1'));
            if (preferences?.theme === 'dark') document.documentElement.dataset.customerTheme = 'dark';
        } catch {}
    </script>
    @viteReactRefresh
    @vite('src/main.jsx')
    @foreach ($preloads as $file => $rel)
        <link rel="{{ $rel }}" href="{{ asset('build/'.$file) }}" crossorigin @if ($rel === 'preload') as="style" @endif>
    @endforeach
</head>
<body class="{{ $data['bodyClass'] }}">
    <div id="app" style="display: contents" @if ($data['mode'] === 'login') data-login-page="true" @endif></div>
</body>
</html>
