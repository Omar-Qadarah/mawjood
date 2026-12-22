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
use App\Support\AdminSearchPage;
use App\Support\AdminTableSort;
use App\Support\AmmanDates;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class AuditLogController extends Controller
{
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'action' => ['nullable', 'string', 'max:60'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', ...($request->filled('from') ? ['after_or_equal:from'] : [])],
            'actor' => ['nullable', Rule::in(['named', 'system', 'unrecorded'])],
        ]);
        $actions = AuditLog::query()->select('action')->distinct()->orderBy('action')->pluck('action')
            ->map(fn (string $action) => $action === AuditLog::UPDATED_WITHOUT_ACTOR ? 'pharmacy.updated' : $action)
            ->unique()->sort()->values();

        $events = AmmanDates::filter(AuditLog::query()->with('actor:id,name'), 'created_at', $filters);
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

        $events = AdminTableSort::apply($request, $events->latest(), [
            'when' => 'created_at',
            'activity' => 'action',
            'actor' => DB::raw("COALESCE((SELECT name FROM users WHERE users.id = audit_logs.actor_id),
                CASE WHEN action = 'pharmacy.updated_legacy' THEN 'Actor not recorded' ELSE 'System' END)"),
        ])
            ->orderByDesc('id');

        return AuditLogResource::collection(AdminSearchPage::paginate($events, AdminPageSize::fromRequest($request, 20), $search !== ''))
            ->additional(['filters' => ['actions' => $actions, 'action_labels' => array_intersect_key(config('audit.actions'), array_flip($actions->all()))]]);
    }

    public function show(AuditLog $event): AuditLogResource
    {
        return AuditLogResource::make($event->load('actor:id,name'));
    }

    private function applySearch(Builder $events, string $search): void
    {
        $identifier = strtr($search, array_combine(
            preg_split('//u', '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', -1, PREG_SPLIT_NO_EMPTY),
            str_split('01234567890123456789'),
        ));
        $pattern = '%'.strtr($search, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $matchingActions = array_keys(array_filter(config('audit.actions'), fn (array $copy) => collect($copy)
            ->contains(fn (string $label) => mb_stripos($label, $search) !== false)));
        if (in_array('pharmacy.updated', $matchingActions, true)) {
            $matchingActions[] = AuditLog::UPDATED_WITHOUT_ACTOR;
        }

        $events->where(function (Builder $matches) use ($identifier, $pattern, $matchingActions): void {
            $matches->whereRaw("REPLACE(REPLACE(action, '.', ' '), '_', ' ') LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("action LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereIn('action', $matchingActions)
                ->orWhereHas('actor', fn (Builder $actor) => $actor->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));

            foreach (['old_values', 'new_values'] as $column) {
                foreach (['name', 'name_ar', 'name_en'] as $field) {
                    $matches->orWhereRaw("JSON_UNQUOTE(JSON_EXTRACT($column, '$.$field')) LIKE ? ESCAPE '!'", [$pattern]);
                }
            }

            $types = [
                'pharmacy' => Pharmacy::class, 'صيدلية' => Pharmacy::class,
                'prescription' => Prescription::class, 'وصفة' => Prescription::class,
                'reservation' => Reservation::class, 'حجز' => Reservation::class,
                'customer' => User::class, 'عميل' => User::class,
                'medicine' => \App\Models\Medicine::class, 'دواء' => \App\Models\Medicine::class,
                'insurance' => \App\Models\InsuranceCompany::class, 'شركة تأمين' => \App\Models\InsuranceCompany::class,
                'review request' => \App\Models\ReviewRequest::class, 'طلب مراجعة' => \App\Models\ReviewRequest::class,
            ];
            if (preg_match('/^(?:(.+?)\s+)?#?([0-9]{1,18})$/uD', $identifier, $record)) {
                $prefix = mb_strtolower($record[1]);
                if ($prefix === '') {
                    $matches->orWhere('id', $record[2])->orWhere('subject_id', $record[2]);
                } elseif (isset($types[$prefix])) {
                    $matches->orWhere(fn (Builder $subject) => $subject->where('subject_id', $record[2])->where('subject_type', $types[$prefix]));
                }
            }
        });
    }
}
