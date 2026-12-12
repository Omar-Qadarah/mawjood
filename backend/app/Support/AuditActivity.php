<?php

namespace App\Support;

use App\Actions\Pharmacy\PharmacyReviewData;
use App\Models\AuditLog;
use App\Models\InsuranceCompany;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

final class AuditActivity
{
    private const PHOTOS = ['profile_photo', 'cover_photo', 'package_photo'];

    public static function snapshot(Model $record): array
    {
        $base = $record->attributesToArray();

        if ($record instanceof Pharmacy) {
            $base['insurers'] = $record->insuranceCompanies()->orderBy('insurance_companies.id')
                ->get(['insurance_companies.id', 'insurance_companies.name', 'insurance_companies.name_ar', 'insurance_companies.name_en'])
                ->map(fn (InsuranceCompany $company) => $company->only(['id', 'name', 'name_ar', 'name_en']))->all();
            $base['profile_photo'] = $record->profile_photo_path;
            $base['cover_photo'] = $record->cover_photo_path;
        } elseif ($record instanceof Medicine) {
            $base['ingredients'] = $record->ingredients()->with('activeIngredient:id,name_ar,name_en')
                ->orderBy('active_ingredient_id')->get()->map(fn ($item) => [
                    'id' => $item->active_ingredient_id,
                    'name_ar' => $item->activeIngredient?->name_ar,
                    'name_en' => $item->activeIngredient?->name_en,
                    ...$item->only(['strength_value', 'strength_unit', 'per_value', 'per_unit']),
                ])->all();
            $base['package_photo'] = $record->package_photo_path ?? (DemoMedicinePhotos::packageUrl($record) ? 'demo' : null);
        }

        return array_intersect_key($base, array_flip(self::fields($record::class)));
    }

    public static function record(User $actor, Model $record, string $action, ?array $before, ?array $after): void
    {
        $allowed = array_flip(self::fields($record::class));
        $before = $before === null ? null : array_intersect_key($before, $allowed);
        $after = $after === null ? null : array_intersect_key($after, $allowed);

        $changed = array_filter(array_keys($allowed), fn (string $key) => ($before[$key] ?? null) !== ($after[$key] ?? null));
        if ($changed === []) {
            return;
        }

        // Retain record labels for lookup after a rename or deletion.
        $stored = array_flip([...$changed, 'name', 'name_ar', 'name_en', ...($record instanceof Pharmacy ? ['status'] : [])]);
        $before = $before === null ? null : array_intersect_key($before, $stored);
        $after = $after === null ? null : array_intersect_key($after, $stored);

        foreach (self::PHOTOS as $key) {
            $old = $before[$key] ?? null;
            $new = $after[$key] ?? null;
            if ($before !== null && array_key_exists($key, $before)) {
                $before[$key] = $old ? 'attached' : null;
            }
            if ($after !== null && array_key_exists($key, $after)) {
                $after[$key] = $new ? ($old && $old !== $new ? 'replaced' : 'attached') : null;
            }
        }

        if ($record instanceof User) {
            if (isset($before['email'], $after['email']) && $before['email'] !== $after['email']) {
                $after['email_changed'] = true;
            }

            if (isset($before['email'])) {
                $before['email'] = self::maskEmail($before['email']);
            }
            if (isset($after['email'])) {
                $after['email'] = self::maskEmail($after['email']);
            }
        }

        AuditLog::forceCreate([
            'actor_id' => $actor->id,
            'action' => $action,
            'subject_type' => $record::class,
            'subject_id' => $record->getKey(),
            'old_values' => $before,
            'new_values' => $after,
            'created_at' => now(),
        ]);
    }

    public static function changes(AuditLog $event): array
    {
        $old = $event->old_values ?? [];
        $new = $event->new_values ?? [];
        $changes = [];
        foreach (self::fields($event->subject_type) as $key) {
            $before = self::displayValue($key, $old[$key] ?? null);
            $after = self::displayValue($key, $new[$key] ?? null);
            if ($before !== $after || ($key === 'email' && ($new['email_changed'] ?? false))) {
                $changes[] = ['field' => $key, 'before' => $before, 'after' => $after];
            }
        }

        return $changes;
    }

    public static function forgetCustomerIdentity(User $customer): void
    {
        AuditLog::query()->where('subject_type', User::class)->where('subject_id', $customer->id)
            ->update([
                'old_values' => DB::raw("JSON_REMOVE(old_values, '$.name', '$.email')"),
                'new_values' => DB::raw("JSON_REMOVE(new_values, '$.name', '$.email', '$.email_changed')"),
            ]);
    }

    private static function fields(string $type): array
    {
        return match ($type) {
            Pharmacy::class => [...PharmacyReviewData::FIELDS, 'status', 'insurers', 'profile_photo', 'cover_photo'],
            Medicine::class => ['name_ar', 'name_en', 'generic_name_ar', 'generic_name_en', 'brand_name', 'manufacturer_name',
                'dosage_form', 'route', 'strength_text', 'pack_size', 'pack_unit', 'dispensing_class', 'catalog_status',
                'barcode', 'jfda_registration_no', 'registration_status', 'registration_expiry', 'official_price',
                'currency', 'official_price_effective_date', 'ingredients', 'package_photo'],
            InsuranceCompany::class => ['name', 'name_ar', 'name_en', 'is_active'],
            User::class => ['name', 'email', 'is_active', 'identity_state'],
            Reservation::class => ['status', 'decline_reason_code'],
            ReviewRequest::class => ['status', 'type', 'pharmacy_id', 'insurance_company_id', 'rejection_reason'],
            default => [],
        };
    }

    private static function displayValue(string $key, mixed $value): mixed
    {
        if (in_array($key, self::PHOTOS, true)) {
            return in_array($value, ['attached', 'replaced'], true) ? $value : null;
        }
        if ($key === 'email' && is_string($value) && str_contains($value, '@') && ! str_contains($value, '***')) {
            return self::maskEmail($value);
        }
        if (! is_array($value)) {
            return $value;
        }

        $fields = match ($key) {
            'opening_hours' => ['day', 'opens_at', 'closes_at', 'date'],
            'ingredients' => ['id', 'name_ar', 'name_en', 'strength_value', 'strength_unit', 'per_value', 'per_unit'],
            'insurers' => ['id', 'name', 'name_ar', 'name_en'],
            default => [],
        };

        $entries = array_map(fn (array $entry) => array_intersect_key($entry, array_flip($fields)), array_filter($value, 'is_array'));

        return array_values(array_filter($entries)) ?: null;
    }

    private static function maskEmail(string $email): string
    {
        $at = strrpos($email, '@');

        if ($at === false) {
            return '***';
        }

        $local = substr($email, 0, $at);
        $prefix = mb_substr($local, 0, max(0, min(2, mb_strlen($local) - 1)));

        return $prefix.'***'.substr($email, $at);
    }
}

