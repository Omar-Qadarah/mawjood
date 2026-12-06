<?php

namespace App\Support;

use Closure;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

final class CheckedTable
{
    /** @param array<string, string> $checks */
    public static function create(string $table, Closure $columns, array $checks): void
    {
        $schema = Schema::getFacadeRoot();
        $connection = $schema->getConnection();
        $grammar = $connection->getSchemaGrammar();
        $sqlite = $connection->getDriverName() === 'sqlite';
        $constraints = [];

        foreach ($checks as $name => $expression) {
            if ($sqlite) {
                // SQLite uses a case-sensitive text comparison for these columns.
                $expression = preg_replace('/CAST\((\w+) AS BINARY\)/i', '$1 COLLATE BINARY', $expression);
            }
            $constraints[] = 'CONSTRAINT '.$grammar->wrap($name).' CHECK ('.$expression.')';
        }

        if (! $sqlite) {
            $schema->create($table, $columns);
            $connection->statement('ALTER TABLE '.$grammar->wrapTable($table).' ADD '.implode(', ADD ', $constraints));

            return;
        }

        // SQLite requires table checks to be declared as part of CREATE TABLE.
        $blueprint = new Blueprint($connection, $table);
        $blueprint->create();
        $columns($blueprint);
        $statements = $blueprint->toSql();
        $create = array_shift($statements);
        $connection->statement(substr($create, 0, -1).', '.implode(', ', $constraints).')');
        foreach ($statements as $statement) {
            $connection->statement($statement);
        }
    }
}
