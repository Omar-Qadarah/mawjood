<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\InsuranceCompany;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortalSearchController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $term = trim($request->validate(['q' => 'required|string|min:1|max:150'])['q']);
        $user = $request->user();
        $admin = $request->routeIs('api.v1.admin.quick-search');
        $pattern = '%'.strtr($term, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $identifier = strtr(ltrim($term, '#'), array_combine(
            preg_split('//u', '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', -1, PREG_SPLIT_NO_EMPTY),
            str_split('01234567890123456789'),
        ));
        $id = ctype_digit($identifier) ? $identifier : null;
        $codePattern = '%'.strtr($identifier, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $owned = $user->memberships()->where('role', MembershipRole::Owner->value)->where('is_active', true)->select('pharmacy_id');

        $pharmacies = Pharmacy::query()->when(! $admin, fn (Builder $query) => $query->whereIn('id', clone $owned));
        $reservations = Reservation::query()->when(! $admin, fn (Builder $query) => $query->whereIn('pharmacy_id', clone $owned));
        $this->matches($pharmacies, $pattern, ['name_ar', 'name_en', 'license_no', 'city', 'governorate', 'phone'], $id);
        $reservations->where(function (Builder $query) use ($id, $pattern, $codePattern): void {
            $query->whereRaw("code LIKE ? ESCAPE '!'", [$codePattern]);
            if ($id !== null) $query->orWhere($query->getModel()->getQualifiedKeyName(), $id);
            $query->orWhereHas('user', fn (Builder $user) => $this->matches($user, $pattern, ['name', 'email']))
                ->orWhereHas('items', fn (Builder $items) => $this->matches($items, $pattern, ['medicine_name_snapshot']));
        });

        $data = [
            'pharmacies' => $this->firstMatches($pharmacies, $id)->map(fn (Pharmacy $row) => $this->named($row) + ['detail' => $row->city]),
            'reservations' => $this->firstMatches($reservations->with('pharmacy:id,name_ar,name_en'), $id, $identifier)
                ->map(fn (Reservation $row) => ['id' => $row->id, 'ar' => $row->code, 'en' => $row->code,
                    'detail_ar' => $row->pharmacy?->name_ar, 'detail_en' => $row->pharmacy?->name_en]),
        ];

        if (! $admin) {
            $inventory = InventoryItem::query()->whereIn('pharmacy_id', clone $owned)
                ->where(function (Builder $query) use ($term, $id): void {
                    $query->whereHas('medicine', fn (Builder $medicine) => $medicine->matchingCatalogSearch($term));
                    if ($id !== null) $query->orWhere($query->getModel()->getQualifiedKeyName(), $id);
                })->with('medicine:id,name_ar,name_en,strength_text', 'pharmacy:id,name_ar,name_en');
            $data['inventory'] = $this->firstMatches($inventory, $id)->map(fn (InventoryItem $row) => [
                ...$this->named($row->medicine), 'id' => $row->id, 'detail' => $row->medicine->strength_text,
                'detail_ar' => $row->pharmacy?->name_ar, 'detail_en' => $row->pharmacy?->name_en,
            ]);
        } else {
            $medicines = Medicine::query()->where(function (Builder $query) use ($term, $id): void {
                $query->matchingCatalogSearch($term);
                if ($id !== null) $query->orWhere($query->getModel()->getQualifiedKeyName(), $id);
            });
            $data['medicines'] = $this->firstMatches($medicines, $id)
                ->map(fn (Medicine $row) => $this->named($row) + ['detail' => $row->strength_text]);
            $data['insurance'] = $this->firstMatches($this->matches(InsuranceCompany::query(), $pattern, ['name','name_ar','name_en'], $id), $id)
                ->map(fn (InsuranceCompany $row) => ['id' => $row->id, 'ar' => $row->name_ar ?: $row->name, 'en' => $row->name_en ?: $row->name]);
            $customers = User::query()->where('platform_role', PlatformRole::Customer->value)->whereNull('anonymized_at');
            $data['customers'] = $this->firstMatches($this->matches($customers, $pattern, ['name','email'], $id), $id)
                ->map(fn (User $row) => ['id' => $row->id, 'ar' => $row->name, 'en' => $row->name, 'detail' => $row->email]);
            $reviews = $this->matches(ReviewRequest::query(), $pattern, ['search_text'], $id)->with('pharmacy:id,name_ar,name_en');
            $data['requests'] = $this->firstMatches($reviews, $id)->map(fn (ReviewRequest $row) => [
                'id' => $row->id, 'ar' => $row->pharmacy?->name_ar, 'en' => $row->pharmacy?->name_en, 'detail' => '#'.$row->id,
            ]);
            $data['audit'] = $this->firstMatches($this->matches(AuditLog::query(), $pattern, ['action'], $id), $id)
                ->map(fn (AuditLog $row) => ['id' => $row->id, 'ar' => $row->action, 'en' => $row->action, 'detail' => '#'.$row->id]);
        }

        return response()->json(['data' => $data], headers: ['Cache-Control' => 'private, no-store']);
    }

    private function matches(Builder $query, string $pattern, array $fields, ?string $id = null): Builder
    {
        return $query->where(function (Builder $where) use ($pattern, $fields, $id): void {
            foreach ($fields as $field) $where->orWhereRaw("$field LIKE ? ESCAPE '!'", [$pattern]);
            if ($id !== null) $where->orWhere($where->getModel()->getQualifiedKeyName(), $id);
        });
    }

    private function firstMatches(Builder $query, ?string $id, ?string $code = null)
    {
        if ($id !== null) $query->orderByRaw('CASE WHEN id = ? THEN 0 ELSE 1 END', [$id]);
        if ($code !== null) $query->orderByRaw('CASE WHEN code = ? THEN 0 ELSE 1 END', [$code]);
        return $query->orderByDesc('id')->limit(5)->get();
    }

    private function named(Pharmacy|Medicine $row): array
    {
        return ['id' => $row->id, 'ar' => $row->name_ar ?: $row->name_en, 'en' => $row->name_en ?: $row->name_ar];
    }
}

