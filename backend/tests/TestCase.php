<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use PDO;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (DB::getDriverName() !== 'sqlite') {
            return;
        }

        // Some PDO SQLite builds omit the math functions used by medicine search.
        $pdo = DB::getPdo();
        foreach (['asin', 'sqrt', 'sin', 'cos'] as $function) {
            $pdo->sqliteCreateFunction($function, fn (?float $value) => $value === null ? null : $function($value), 1, PDO::SQLITE_DETERMINISTIC);
        }
        $pdo->sqliteCreateFunction('radians', fn (?float $value) => $value === null ? null : deg2rad($value), 1, PDO::SQLITE_DETERMINISTIC);
        $pdo->sqliteCreateFunction('power', fn (?float $base, ?float $exponent) => $base === null || $exponent === null ? null : $base ** $exponent, 2, PDO::SQLITE_DETERMINISTIC);
        $pdo->sqliteCreateFunction('least', fn (?float $first, ?float $second) => $first === null || $second === null ? null : min($first, $second), 2, PDO::SQLITE_DETERMINISTIC);
        $pdo->sqliteCreateFunction('regexp_replace', fn (?string $value, string $pattern, string $replacement) =>
            $value === null ? null : preg_replace('~'.$pattern.'~iu', $replacement, $value), 3, PDO::SQLITE_DETERMINISTIC);
    }
}
