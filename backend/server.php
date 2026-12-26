<?php

// Only the private demo proxy terminates TLS for this exact host.
if (getenv('MAWJOOD_DEMO_HOST') && ($_SERVER['REMOTE_ADDR'] ?? '') === '127.0.0.1'
    && ($_SERVER['HTTP_HOST'] ?? '') === getenv('MAWJOOD_DEMO_HOST')
    && ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https') {
    $_SERVER['HTTPS'] = 'on';
}

$uri = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '');

if (in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)
    && preg_match('~^/build/assets/[a-zA-Z0-9_.-]+-[a-zA-Z0-9_-]{8}\.(js|css|woff2|png|webp|jpg|svg|avif)$~D', $uri, $asset)) {
    $path = __DIR__.'/public'.$uri;

    if (is_file($path)) {
        $types = [
            'css' => 'text/css', 'js' => 'text/javascript', 'woff2' => 'font/woff2',
            'png' => 'image/png', 'webp' => 'image/webp', 'jpg' => 'image/jpeg',
            'svg' => 'image/svg+xml', 'avif' => 'image/avif',
        ];
        header('Cache-Control: public, max-age=31536000, immutable');
        header('Content-Type: '.$types[$asset[1]]);

        if (in_array($asset[1], ['js', 'css'], true)) {
            header('Vary: Accept-Encoding');
            $weights = [];
            foreach (explode(',', $_SERVER['HTTP_ACCEPT_ENCODING'] ?? '') as $entry) {
                if (preg_match('/^\s*(br|gzip)\s*(?:;\s*q=([01](?:\.\d{1,3})?))?\s*$/i', $entry, $match)) {
                    $weights[strtolower($match[1])] = (float) ($match[2] ?? 1);
                }
            }
            $best = 0;
            foreach (['br' => '.br', 'gzip' => '.gz'] as $type => $suffix) {
                if (($weights[$type] ?? 0) > $best && is_file($path.$suffix)) {
                    $best = $weights[$type];
                    $encoding = $type;
                    $compressed = $path.$suffix;
                }
            }
            if ($best > 0) {
                header('Content-Encoding: '.$encoding);
                $path = $compressed;
            }
        }

        header('Content-Length: '.filesize($path));
        if ($_SERVER['REQUEST_METHOD'] === 'GET') {
            readfile($path);
        }

        return true;
    }
}

// Surface processing time separately from browser and local server queue delays.
if ($uri === '/' && ($_SERVER['REMOTE_ADDR'] ?? '') === '127.0.0.1') {
    header_register_callback(static function (): void {
        $elapsed = (microtime(true) - $_SERVER['REQUEST_TIME_FLOAT']) * 1000;
        header('Server-Timing: php;dur='.round($elapsed, 1), false);
    });
}

return require __DIR__.'/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
