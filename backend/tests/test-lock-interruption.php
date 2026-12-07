<?php

use Symfony\Component\Process\InputStream;
use Symfony\Component\Process\Process;
use Tests\TestDatabaseLock;

$backend = dirname(__DIR__);
require $backend.'/vendor/autoload.php';

$mode = $argv[1] ?? null;
if ($mode !== null) {
    if ($mode === 'hold-run' || $mode === 'probe-run') {
        fwrite(STDOUT, TestDatabaseLock::acquireRun().PHP_EOL);
    } elseif ($mode === 'hold-suite' || $mode === 'probe-suite') {
        TestDatabaseLock::acquireSuite();
        fwrite(STDOUT, "Suite ready\n");
    } else {
        throw new InvalidArgumentException("Unknown lock test mode: $mode");
    }

    if ($mode === 'hold-run' || $mode === 'hold-suite') {
        fflush(STDOUT);
        fgets(STDIN);
    }
    exit(0);
}

$environment = [
    'APP_ENV' => 'testing',
    'APP_CONFIG_CACHE' => 'bootstrap/cache/config.phpunit.php',
    'DB_CONNECTION' => 'mysql',
    'DB_DATABASE' => TestDatabaseLock::DATABASE,
    'DB_URL' => '',
];

function lockProcess(string $mode, string $backend, array $environment, string|false $owner = false): Process
{
    return new Process([PHP_BINARY, __FILE__, $mode], $backend, $environment + [
        TestDatabaseLock::OWNER_ENV => $owner,
    ], timeout: 10);
}

function waitForLock(Process $process): string
{
    $process->setInput(new InputStream());
    $process->start();
    $output = '';
    $ready = $process->waitUntil(static function (string $type, string $chunk) use (&$output): bool {
        if ($type === Process::OUT) {
            $output .= $chunk;
        }

        return str_contains($output, "\n");
    });

    if (! $ready) {
        throw new RuntimeException('Lock holder exited before it was ready. '.$process->getErrorOutput());
    }

    return trim($output);
}

function interruptLockHolder(Process $process): void
{
    if (! $process->isRunning()) {
        throw new RuntimeException('The lock holder exited before it could be interrupted.');
    }

    $process->signal(9);
    if ($process->wait() === 0) {
        throw new RuntimeException('The lock holder exited normally instead of being interrupted.');
    }
}

$runner = lockProcess('hold-run', $backend, $environment);
$suite = null;
try {
    // Keep the holders as sibling processes so interrupting the runner leaves its suite alive on Windows too.
    $owner = waitForLock($runner);
    if (! ctype_digit($owner)) {
        throw new RuntimeException("Expected a MySQL runner connection ID, got: $owner");
    }

    $suite = lockProcess('hold-suite', $backend, $environment, $owner);
    waitForLock($suite);
    interruptLockHolder($runner);

    // Prove the run lock is free before trying the standalone suite. Only the orphaned suite should block it.
    lockProcess('probe-run', $backend, $environment)->mustRun();
    $contender = lockProcess('probe-suite', $backend, $environment);
    if ($contender->run() !== 1 || ! str_contains($contender->getErrorOutput(), 'Another test run is using '.TestDatabaseLock::DATABASE)) {
        throw new RuntimeException('The surviving suite did not block the competing run. '.$contender->getOutput().$contender->getErrorOutput());
    }
    fwrite(STDOUT, "PASS The surviving suite blocks another run after the runner is interrupted.\n");

    interruptLockHolder($suite);
    lockProcess('probe-suite', $backend, $environment)->mustRun();
    fwrite(STDOUT, "PASS Interrupting the suite releases the lock and a new run can acquire it.\n");
} finally {
    $suite?->stop(0);
    $runner->stop(0);
}
