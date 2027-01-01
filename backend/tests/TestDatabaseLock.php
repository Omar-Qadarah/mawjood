<?php

namespace Tests;

use Illuminate\Database\Connectors\ConnectionFactory;
use Illuminate\Foundation\Bootstrap\LoadConfiguration;
use Illuminate\Foundation\Bootstrap\LoadEnvironmentVariables;
use PDO;
use RuntimeException;

final class TestDatabaseLock
{
    public const DATABASE = 'mawjoodsolidtest';

    public const OWNER_ENV = 'MAWJOOD_TEST_LOCK_OWNER';

    private const RUN_LOCK = 'mawjoodsolidtest:run';

    private const SUITE_LOCK = 'mawjoodsolidtest:suite';

    // Keeping the connection alive holds the advisory locks until this process exits.
    private static PDO $connection;

    public static function acquireRun(): string
    {
        $connection = self::connect();
        self::lock($connection, self::RUN_LOCK);
        self::$connection = $connection;

        return (string) $connection->query('SELECT CONNECTION_ID()')->fetchColumn();
    }

    public static function acquireSuite(): void
    {
        $connection = self::connect();
        $parent = getenv(self::OWNER_ENV);
        $owner = self::scalar($connection, 'SELECT IS_USED_LOCK(?)', self::RUN_LOCK);
        if ($parent === false || $owner === null || (string) $owner !== $parent) {
            self::lock($connection, self::RUN_LOCK);
        }

        // A child still owns the suite lock if the combined runner exits early.
        self::lock($connection, self::SUITE_LOCK);
        self::$connection = $connection;
    }

    private static function connect(): PDO
    {
        $app = require dirname(__DIR__).'/bootstrap/app.php';
        if ($app->configurationIsCached()) {
            throw new RuntimeException('Remove the cached test configuration before running the suites.');
        }

        // Load settings without installing Laravel's error handlers in PHPUnit.
        $app->bootstrapWith([LoadEnvironmentVariables::class, LoadConfiguration::class]);
        $config = $app['config'];
        $mysql = $config->get('database.connections.mysql');
        if (! $app->environment('testing') || $config->get('database.default') !== 'mysql'
            || $mysql['host'] !== '127.0.0.1' || (string) $mysql['port'] !== '3317'
            || filled($mysql['unix_socket'] ?? null)
            || $mysql['database'] !== self::DATABASE || filled($mysql['url'] ?? null)) {
            throw new RuntimeException('The test suites require the local MySQL server on 127.0.0.1 port 3317 and test schema '.self::DATABASE.'.');
        }

        $connection = (new ConnectionFactory($app))->make($mysql, 'mysql')->getPdo();
        if ($connection->query('SELECT DATABASE()')->fetchColumn() !== self::DATABASE) {
            throw new RuntimeException('The database server selected an unexpected test schema.');
        }

        return $connection;
    }

    private static function lock(PDO $connection, string $name): void
    {
        if ((string) self::scalar($connection, 'SELECT GET_LOCK(?, 0)', $name) !== '1') {
            fwrite(STDERR, 'Another test run is using '.self::DATABASE.'. Try again after it finishes.'.PHP_EOL);
            exit(1);
        }
    }

    private static function scalar(PDO $connection, string $sql, string $name): mixed
    {
        $statement = $connection->prepare($sql);
        $statement->execute([$name]);

        return $statement->fetchColumn();
    }
}
