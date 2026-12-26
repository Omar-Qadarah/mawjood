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
            'demo', null, InputOption::VALUE_NONE, 'Run built assets with OPcache, private Tailscale and Stripe test payments',
        ], [
            'without-payments', null, InputOption::VALUE_NONE, 'Skip automatic Stripe forwarding and reservation jobs',
        ]];
    }

    protected function serverCommand()
    {
        $command = parent::serverCommand();
        if ($this->option('demo')) {
            array_splice($command, 1, 0, [
                ...(! extension_loaded('Zend OPcache') ? ['-d', 'zend_extension=opcache'] : []),
                '-d', 'opcache.enable_cli=1', '-d', 'opcache.validate_timestamps=1',
                '-d', 'opcache.revalidate_freq=0', '-d', 'display_errors=0',
            ]);
        }

        return $command;
    }

    public function handle()
    {
        $demo = $this->option('demo');
        $portNumber = $demo ? 8010 : 8000;
        $key = (string) config('services.stripe_reservations.secret');
        if (! app()->environment('local') || $this->option('without-payments')
            || $this->host() !== '127.0.0.1' || $this->port() !== $portNumber
            || config('services.stripe_reservations.enabled') !== true || ! str_starts_with($key, 'sk_test_')) {
            if ($demo) {
                $this->error('Demo requires local mode, 127.0.0.1:8010 and enabled Stripe test credentials.');

                return self::FAILURE;
            }

            return parent::handle();
        }

        $cli = (new ExecutableFinder)->find('stripe', null, [getenv('LOCALAPPDATA').'/MawjoodStripeTools']);
        if (! $cli || app()->configurationIsCached()) {
            $this->warn('Automatic payments unavailable. Install Stripe CLI and run php artisan config:clear.');

            return $demo ? self::FAILURE : parent::handle();
        }

        // Do not forward events to another application already listening on this port.
        $port = @stream_socket_server('tcp://127.0.0.1:'.$portNumber);
        if (! $port) {
            $this->error("Port $portNumber is busy. Stop the existing server first.");

            return self::FAILURE;
        }

        // Close before spawning Stripe CLI. Windows children can inherit an open socket.
        fclose($port);

        $tunnel = $demo ? new DemoTunnel($portNumber) : null;
        $environment = $tunnel?->environment() ?? [];
        $listener = new Process([
            $cli, 'listen', '--events',
            'checkout.session.completed,checkout.session.async_payment_succeeded,payment_intent.payment_failed,refund.created,refund.updated',
            '--forward-to', "http://127.0.0.1:$portNumber/api/v1/stripe/reservation-webhook",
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
            $previous = $_ENV;
            $_ENV = $environment + $_ENV;
            $_ENV['STRIPE_RESERVATION_TEST_WEBHOOK_SECRET'] = $secret;
            try {
                $server = $this->startProcess(false);
            } finally {
                $_ENV = $previous;
            }

            $next = 0;
            while (! $stopping && $server->isRunning()) {
                if ($next && $tunnel && ! $tunnel->running()) {
                    $this->error('Tailscale stopped. Restart the demo.');

                    return self::FAILURE;
                }
                if (! $listener->isRunning()) {
                    $this->error('Stripe listener stopped. Restart php artisan serve.');

                    return self::FAILURE;
                }
                if ($this->serverRunningHasBeenDisplayed && time() >= $next) {
                    if ($next === 0) {
                        if ($tunnel) {
                            $tunnel->start();
                            $this->info('Open on both devices: '.$environment['APP_URL']);
                        }
                        $this->info('Stripe test webhook ready. Checking expiry and refunds every minute.');
                    }
                    $this->checkReservations();
                    $next = time() + 60;
                }
                usleep(250000);
            }

            return $stopping ? self::SUCCESS : $server->getExitCode();
        } finally {
            $tunnel?->stop();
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
        if ($this->option('demo')) {
            try {
                app(\App\Actions\Reservation\RecordPickupReminders::class)->execute();
            } catch (Throwable $exception) {
                report($exception);
                $this->warn('Pickup reminders failed. Retrying in one minute.');
            }
        }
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
