<?php

$uri = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? '');

if (in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)
    && preg_match('~^/build/assets/[a-zA-Z0-9_.-]+-[a-zA-Z0-9_-]{8}\.(js|css)$~D', $uri, $asset)) {
    $path = __DIR__.'/public'.$uri;

    if (is_file($path)) {
        header('Cache-Control: public, max-age=31536000, immutable');
        header('Vary: Accept-Encoding');
        header('Content-Type: '.($asset[1] === 'css' ? 'text/css' : 'text/javascript'));

        $body = file_get_contents($path);
        foreach (explode(',', $_SERVER['HTTP_ACCEPT_ENCODING'] ?? '') as $encoding) {
            [$type, $quality] = array_pad(explode(';', trim($encoding), 2), 2, null);
            if (strcasecmp(trim($type), 'gzip') === 0 && ($quality === null || (float) substr(trim($quality), 2) > 0)) {
                $compressed = gzencode($body, 6);
                if ($compressed !== false && strlen($compressed) < strlen($body)) {
                    $body = $compressed;
                    header('Content-Encoding: gzip');
                }
                break;
            }
        }

        header('Content-Length: '.strlen($body));
        if ($_SERVER['REQUEST_METHOD'] === 'GET') {
            echo $body;
        }

        return true;
    }
}

return require __DIR__.'/vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
