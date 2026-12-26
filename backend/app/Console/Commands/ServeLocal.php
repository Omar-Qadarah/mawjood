<?php

namespace App\Console\Commands;

use Illuminate\Foundation\Console\ServeCommand;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;
use Throwable;

#[AsCommand(name: 'serve')]
class ServeLocal extends ServeCommand
{
    protected function getOptions()
    {
        return [...parent::getOptions(), [
            'without-payments', null, InputOption::VALUE_NONE, 'Skip automatic Stripe forwarding and reservation jobs',
        ]];
    }

    public function handle()
    {
        $key = (string) config('services.stripe_reservations.secret');
        if (! app()->environment('local') || $this->option('without-payments')
            || $this->host() !== '127.0.0.1' || $this->port() !== 8000
            || config('services.stripe_reservations.enabled') !== true || ! str_starts_with($key, 'sk_test_')) {
            return parent::handle();
        }

        $localCli = base_path('vendor/mawjood-tools/stripe.exe');
        $cli = PHP_OS_FAMILY === 'Windows' && is_file($localCli)
            ? $localCli
            : config('services.stripe_reservations.cli_path');
        if (! $cli || ! is_file($cli)) {
            $cli = (new ExecutableFinder)->find('stripe', null, [getenv('LOCALAPPDATA').'/MawjoodStripeTools']);
        }
        if (! $cli || app()->configurationIsCached()) {
            $this->warn('Automatic payments unavailable. Install Stripe CLI and run php artisan config:clear.');

            return parent::handle();
        }

        // Do not forward events to another application already listening on this port.
        $port = @stream_socket_server('tcp://127.0.0.1:8000');
        if (! $port) {
            $this->error('Port 8000 is busy. Stop the existing server first.');

            return self::FAILURE;
        }

        // Close before spawning Stripe CLI. Windows children can inherit an open socket.
        fclose($port);

        $listener = new Process([
            $cli, 'listen', '--events',
            'checkout.session.completed,checkout.session.async_payment_succeeded,payment_intent.payment_failed,refund.created,refund.updated',
            '--forward-to', 'http://127.0.0.1:8000/api/v1/stripe/reservation-webhook',
        ], base_path(), ['STRIPE_API_KEY' => $key], null, null);

        $stopping = false;
        if (function_exists('sapi_windows_set_ctrl_handler')) {
            sapi_windows_set_ctrl_handler(function () use (&$stopping) {
                $stopping = true;
            });
        }

        try {
            $secret = $this->listen($listener);
            if (! $secret || $stopping) {
                $this->error('Stripe test listener unavailable. Check connectivity or use --without-payments.');

                return self::FAILURE;
            }

            // Keep the signing secret in memory for this server and its reservation commands only.
            config(['services.stripe_reservations.webhook_secret' => $secret]);
            $previous = $_ENV['STRIPE_RESERVATION_TEST_WEBHOOK_SECRET'] ?? null;
            $_ENV['STRIPE_RESERVATION_TEST_WEBHOOK_SECRET'] = $secret;
            try {
                $server = $this->startProcess(false);
            } finally {
                if ($previous === null) {
                    unset($_ENV['STRIPE_RESERVATION_TEST_WEBHOOK_SECRET']);
                } else {
                    $_ENV['STRIPE_RESERVATION_TEST_WEBHOOK_SECRET'] = $previous;
                }
            }

            $next = 0;
            while (! $stopping && $server->isRunning()) {
                if (! $listener->isRunning()) {
                    $this->error('Stripe listener stopped. Restart php artisan serve.');

                    return self::FAILURE;
                }
                if ($this->serverRunningHasBeenDisplayed && time() >= $next) {
                    if ($next === 0) {
                        $this->info('Stripe test webhook ready. Checking expiry and refunds every minute.');
                    }
                    $this->checkReservations();
                    $next = time() + 60;
                }
                usleep(250000);
            }

            return $stopping ? self::SUCCESS : $server->getExitCode();
        } finally {
            if (isset($server)) {
                $server->stop();
            }
            $listener->stop();
        }
    }

    private function listen(Process $listener): ?string
    {
        $buffer = '';
        $secret = null;
        $listener->disableOutput()->start(function ($type, $line) use (&$secret, &$buffer) {
            if (! $secret) {
                $buffer .= $line;
                if (preg_match('/whsec_[a-zA-Z0-9_]+(?=[^a-zA-Z0-9_])/', $buffer, $match)) {
                    $secret = $match[0];
                    $buffer = '';
                }
            } elseif (preg_match('/\[(\d{3})\] POST/', $line, $match)) {
                $this->line('Stripe webhook HTTP '.$match[1]);
            }
        });

        $until = time() + 20;
        while (! $secret && time() < $until && $listener->isRunning()) {
            usleep(100000);
        }

        return $secret;
    }

    private function checkReservations(): void
    {
        foreach (['reservations:expire', 'reservations:refund-expired'] as $command) {
            try {
                if ($this->callSilent($command) === self::SUCCESS) {
                    $this->line(now()->format('H:i:s').' '.$command.' OK', null, 'v');

                    continue;
                }
            } catch (Throwable $exception) {
                report($exception);
            }
            $this->warn($command.' failed. Retrying in one minute.');
        }
    }
}
