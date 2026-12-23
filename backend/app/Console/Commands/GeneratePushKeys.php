<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Minishlink\WebPush\VAPID;

class GeneratePushKeys extends Command
{
    protected $signature = 'push:keys';

    protected $description = 'Create a VAPID key pair without replacing existing device keys';

    public function handle(): int
    {
        $path = config('push.key_path');
        if (file_exists($path)) {
            $this->warn('Existing key file left untouched.');
            return self::FAILURE;
        }
        $json = json_encode(VAPID::createVapidKeys(), JSON_THROW_ON_ERROR);
        $handle = fopen($path, 'xb');
        chmod($path, 0600);
        try {
            if (fwrite($handle, $json) !== strlen($json)) {
                return self::FAILURE;
            }
        } finally {
            fclose($handle);
        }

        return self::SUCCESS;
    }
}
