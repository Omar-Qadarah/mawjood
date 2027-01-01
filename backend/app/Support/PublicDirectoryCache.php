<?php

namespace App\Support;

use Closure;
use Predis\Client;
use Predis\PredisException;

final class PublicDirectoryCache
{
    // Fingerprint the actual selected rows so edits from either installation take effect immediately.
    public function remember(string $scope, array $rows, int $seconds, Closure $render): array
    {
        $secret = config('directory.password');
        if (! is_string($secret) || $secret === '' || count($rows) > 2000) {
            return $render();
        }

        $database = config('database.connections.'.config('database.default').'.database');
        $key = 'mawjood:directory:v1:'.hash('sha256', serialize([$database, $scope, $rows]));
        $client = new Client([
            'host' => '127.0.0.1', 'port' => config('directory.port', 16387), 'password' => $secret,
            'timeout' => 0.04, 'read_write_timeout' => 0.06,
        ]);
        try {
            $value = $client->get($key);
            if (is_string($value) && strlen($value) > 64
                && hash_equals(hash_hmac('sha256', $key.substr($value, 64), $secret), substr($value, 0, 64))) {
                return json_decode(substr($value, 64), true, flags: JSON_THROW_ON_ERROR);
            }
        } catch (PredisException) {
            return $render();
        }

        $items = $render();
        $json = json_encode($items, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        try {
            $client->setex($key, $seconds, hash_hmac('sha256', $key.$json, $secret).$json);
        } catch (PredisException) {
            // The current response is already available without Redis.
        }

        return $items;
    }
}
