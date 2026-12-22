<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\MySqlConnection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Pagination\Paginator;

final class AdminSearchPage
{
    public static function paginate(Builder $query, int $size, bool $searching): LengthAwarePaginator
    {
        $db = $query->getConnection();
        if (! $searching || ! ($db instanceof MySqlConnection) || ! $db->isMaria()) {
            return $query->paginate($size)->withQueryString();
        }

        // Evaluate expensive substring and JSON filters once on MariaDB.
        $page = Paginator::resolveCurrentPage();
        $base = $query->toBase();
        $columns = $base->getGrammar()->columnize($base->columns ?? ['*']);
        $rows = $base->select([])->selectRaw('SQL_CALC_FOUND_ROWS '.$columns)
            ->forPage($page, $size)->get();

        // FOUND_ROWS belongs to the preceding statement on this connection.
        // Read it before model hydration or eager loading can issue another query.
        $total = (int) $db->selectOne('SELECT FOUND_ROWS() AS total')->total;
        $models = $query->hydrate($rows->all())->all();
        $items = $query->getModel()->newCollection($query->eagerLoadRelations($models));

        return (new LengthAwarePaginator($items, $total, $size, $page, [
            'path' => Paginator::resolveCurrentPath(),
        ]))->withQueryString();
    }
}
