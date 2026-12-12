<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

final class AmmanDates
{
    public const ZONE = 'Asia/Amman';

    public static function start(string $date): CarbonImmutable
    {
        return CarbonImmutable::parse($date, self::ZONE)->startOfDay();
    }

    public static function filter(Builder $query, string $column, array $filters): Builder
    {
        return $query
            ->when(isset($filters['from']), fn ($query) => $query->where($column, '>=', self::start($filters['from'])->utc()))
            ->when(isset($filters['to']), fn ($query) => $query->where($column, '<', self::start($filters['to'])->addDay()->utc()));
    }

    public static function bucket(string $column, bool $monthly, CarbonImmutable $from, CarbonImmutable $until, string $driver): string
    {
        $zone = new \DateTimeZone(self::ZONE);
        $transitions = $zone->getTransitions($from->timestamp, $until->timestamp);
        $shift = fn (int $seconds) => $driver === 'sqlite'
            ? "datetime($column, '$seconds seconds')"
            : "DATE_ADD($column, INTERVAL $seconds SECOND)";

        // Database servers may not have named time-zone tables installed.
        $local = $shift($transitions[0]['offset']);
        if (count($transitions) > 1) {
            $cases = '';
            foreach (array_reverse(array_slice($transitions, 1)) as $transition) {
                $utc = gmdate('Y-m-d H:i:s', $transition['ts']);
                $cases .= " WHEN $column >= '$utc' THEN ".$shift($transition['offset']);
            }
            $local = "CASE$cases ELSE $local END";
        }

        return $monthly ? "SUBSTR($local, 1, 7)" : "DATE($local)";
    }
}
