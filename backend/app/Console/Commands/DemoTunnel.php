<?php

namespace App\Console\Commands;

use RuntimeException;
use Symfony\Component\Process\ExecutableFinder;
use Symfony\Component\Process\Process;

final class DemoTunnel
{
    private string $cli;
    private Process $process;

    public function __construct(private readonly int $port) {}

    public function environment(): array
    {
        if (! is_file(public_path('build/manifest.json'))) {
            throw new RuntimeException('Build the frontend with npm run build first.');
        }
        $this->cli = (new ExecutableFinder)->find('tailscale', null, ['C:/Program Files/Tailscale'])
            ?? throw new RuntimeException('Install Tailscale first.');
        $status = $this->json(['status', '--json']);
        $dns = rtrim($status['Self']['DNSName'] ?? '', '.');
        if (($status['BackendState'] ?? '') !== 'Running' || ! preg_match('/^[a-z0-9.-]+\.ts\.net$/iD', $dns)) {
            throw new RuntimeException('Connect Tailscale and enable MagicDNS.');
        }
        if (isset($this->json(['serve', 'status', '--json'])['TCP']['8443'])) {
            throw new RuntimeException('Tailscale port 8443 is already in use.');
        }

        $host = $dns.':8443';

        return [
            'MAWJOOD_BUILT_ASSETS' => '1',
            'MAWJOOD_DEMO_HOST' => $host,
            'APP_URL' => 'https://'.$host,
            'APP_DEBUG' => 'false',
            'SANCTUM_STATEFUL_DOMAINS' => $host,
            'SESSION_SECURE_COOKIE' => 'true',
            'SESSION_COOKIE' => 'mawjood_demo_session',
        ];
    }

    public function start(): void
    {
        $this->process = new Process([$this->cli, 'serve', '--https=8443', 'http://127.0.0.1:'.$this->port]);
        $this->process->setTimeout(null)->disableOutput()->start();
        for ($i = 0; $i < 30 && $this->running(); $i++) {
            $status = $this->json(['serve', 'status', '--json']);
            foreach ($status['Foreground'] ?? [] as $config) {
                foreach ($config['Web'] ?? [] as $host => $web) {
                    if (str_ends_with($host, ':8443') && empty($config['AllowFunnel'][$host])
                        && ($web['Handlers']['/']['Proxy'] ?? '') === 'http://127.0.0.1:'.$this->port) {
                        return;
                    }
                }
            }
            usleep(200000);
        }
        throw new RuntimeException('Private Tailscale Serve failed. Check HTTPS permissions and port 8443.');
    }

    public function running(): bool
    {
        return $this->process->isRunning();
    }

    public function stop(): void
    {
        if (isset($this->process)) {
            $this->process->stop();
        }
    }

    private function json(array $args): array
    {
        $command = new Process([$this->cli, ...$args]);
        $command->setTimeout(5)->mustRun();

        return json_decode($command->getOutput(), true, flags: JSON_THROW_ON_ERROR);
    }
}
