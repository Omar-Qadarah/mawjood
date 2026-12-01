<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\AuditLogResource;
use App\Models\AuditLog;
use App\Models\Pharmacy;
use App\Models\Prescription;
use App\Models\Reservation;
use App\Models\User;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class AuditLogController extends Controller
{
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'action' => ['nullable', 'string', 'max:60'],
            'actor' => ['nullable', Rule::in(['named', 'system', 'unrecorded'])],
        ]);
        $actions = AuditLog::query()->select('action')->distinct()->orderBy('action')->pluck('action')
            ->map(fn (string $action) => $action === AuditLog::UPDATED_WITHOUT_ACTOR ? 'pharmacy.updated' : $action)
            ->unique()->sort()->values();

        $events = AuditLog::query()->with('actor:id,name');
        if (isset($filters['action'])) {
            $actionsToMatch = $filters['action'] === 'pharmacy.updated'
                ? ['pharmacy.updated', AuditLog::UPDATED_WITHOUT_ACTOR]
                : [$filters['action']];
            $events->whereIn('action', $actionsToMatch);
        }

        match ($filters['actor'] ?? null) {
            'named' => $events->whereNotNull('actor_id'),
            'system' => $events->whereNull('actor_id')->where('action', '!=', AuditLog::UPDATED_WITHOUT_ACTOR),
            'unrecorded' => $events->whereNull('actor_id')->where('action', AuditLog::UPDATED_WITHOUT_ACTOR),
            default => null,
        };

        $search = trim($filters['search'] ?? '');
        if ($search !== '') {
            $this->applySearch($events, $search);
        }

        $events = AdminTableSort::apply($request, $events->latest(), ['when' => 'created_at', 'activity' => 'action'])
            ->orderByDesc('id');

        return AuditLogResource::collection($events->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString())
            ->additional(['filters' => ['actions' => $actions]]);
    }

    private function applySearch(Builder $events, string $search): void
    {
        $pattern = '%'.strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $events->where(function (Builder $matches) use ($search, $pattern): void {
            $matches->whereRaw("REPLACE(REPLACE(action, '.', ' '), '_', ' ') LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("action LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereHas('actor', fn (Builder $actor) => $actor->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]))
                ->orWhere(fn (Builder $pharmacy) => $pharmacy->where('subject_type', Pharmacy::class)
                    ->where(fn (Builder $names) => $names
                        ->whereRaw("JSON_UNQUOTE(JSON_EXTRACT(new_values, '$.name_en')) LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT(old_values, '$.name_en')) LIKE ? ESCAPE '!'", [$pattern])));

            if (preg_match('/^(?:(pharmacy|prescription|reservation|customer)\s+)?#?([0-9]{1,18})$/i', $search, $record)) {
                $type = match (strtolower($record[1])) {
                    'pharmacy' => Pharmacy::class,
                    'prescription' => Prescription::class,
                    'reservation' => Reservation::class,
                    'customer' => User::class,
                    default => null,
                };
                $matches->orWhere(fn (Builder $subject) => $subject->where('subject_id', $record[2])
                    ->when($type, fn (Builder $query) => $query->where('subject_type', $type)));
            }
        });
    }
}
