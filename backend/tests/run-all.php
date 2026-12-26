<?php

use Symfony\Component\Process\Process;
use Tests\TestDatabaseLock;

$backend = dirname(__DIR__);
$frontend = dirname($backend).'/front end';
chdir($backend);
require 'vendor/autoload.php';
$environment = [
    'APP_ENV' => 'testing',
    'APP_CONFIG_CACHE' => 'bootstrap/cache/config.phpunit.php',
    'DB_CONNECTION' => 'mysql',
    'DB_DATABASE' => TestDatabaseLock::DATABASE,
    'DB_URL' => '',
];

// Windows PHP reads OpenSSL configuration at process startup.
$opensslConfig = dirname(PHP_BINARY).'/extras/ssl/openssl.cnf';
if (PHP_OS_FAMILY === 'Windows' && !getenv('OPENSSL_CONF') && is_file($opensslConfig)) {
    $environment['OPENSSL_CONF'] = $opensslConfig;
}

$configuration = simplexml_load_file('phpunit.xml');
if ($configuration === false) {
    throw new RuntimeException('Could not read phpunit.xml.');
}

foreach ($configuration->php->env as $entry) {
    $name = (string) $entry['name'];
    if (array_key_exists($name, $environment) && (string) $entry['value'] !== $environment[$name]) {
        throw new RuntimeException("phpunit.xml must use the test setting for $name.");
    }
}

foreach ($environment as $name => $value) {
    putenv("$name=$value");
    $_ENV[$name] = $_SERVER[$name] = $value;
}

$owner = TestDatabaseLock::acquireRun();
fwrite(STDOUT, 'Test database: '.TestDatabaseLock::DATABASE.PHP_EOL);

$steps = [
    'Frontend build' => [['node', 'node_modules/vite/bin/vite.js', 'build'], $frontend],
    'Frontend tests' => [['node', '--test', ...glob($frontend.'/tests/*.test.mjs')], $frontend],
    'PHPUnit' => [[PHP_BINARY, 'vendor/bin/phpunit', '--configuration', 'phpunit.xml', '--do-not-cache-result'], $backend],
    'Playwright' => [['node', 'node_modules/playwright/cli.js', 'test'], $frontend],
];

foreach ($steps as $label => [$command, $directory]) {
    fwrite(STDOUT, "\n$label\n");
    $process = new Process($command, $directory, [TestDatabaseLock::OWNER_ENV => $owner]);
    $process->setTimeout(null);
    $status = $process->run(static function (string $type, string $output): void {
        fwrite($type === Process::ERR ? STDERR : STDOUT, $output);
    });
    if ($status !== 0) {
        exit($status);
    }
}
