<!doctype html>
<html lang="ar">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <meta name="color-scheme" content="light dark">
    <title>Mawjood</title>
    <style>body{display:grid;min-height:90dvh;place-items:center;font:bold 22px system-ui}a{color:inherit;text-decoration:none}</style>
</head>
<body>
    <a id="continue" href="{{ $destination }}">موجود · Mawjood</a>
    <script>
        const destination = new URL(document.getElementById('continue').href);
        if (destination.origin === location.origin) {
            history.replaceState(null, '', destination.href);
            addEventListener('pageshow', () => {
                setTimeout(() => location.replace(destination.href), 700);
            }, { once: true });
        }
    </script>
</body>
</html>
