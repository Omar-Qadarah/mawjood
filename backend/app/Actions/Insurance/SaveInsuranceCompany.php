<?php

namespace App\Actions\Insurance;

use App\Models\InsuranceCompany;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class SaveInsuranceCompany
{
    public function save(InsuranceCompany $insurer, array $fields, User $actor): InsuranceCompany
    {
        try {
            return DB::transaction(function () use ($insurer, $fields, $actor): InsuranceCompany {
                if ($insurer->exists) {
                    $insurer = InsuranceCompany::query()->lockForUpdate()->findOrFail($insurer->getKey());
                }
                $previous = $insurer->exists ? AuditActivity::snapshot($insurer) : null;
                if (isset($fields['name_ar'], $fields['name_en'])) {
                    $canonical = preg_match('/\p{Arabic}/u', $insurer->name ?? '') ? 'name_ar' : 'name_en';
                    $fields['name'] = $fields[$canonical];
                } elseif (isset($fields['name']) && ($insurer->name_ar || $insurer->name_en)) {
                    $language = preg_match('/\p{Arabic}/u', $fields['name']) ? 'name_ar' : 'name_en';
                    $fields[$language] = $fields['name'];
                }

                $insurer->fill($fields)->save();
                $insurer->refresh();
                AuditActivity::record($actor, $insurer, $previous === null ? 'insurance_company.created' : 'insurance_company.updated',
                    $previous, AuditActivity::snapshot($insurer));

                return $insurer;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            throw ValidationException::withMessages(['name' => 'An insurance company is already registered under this name.']);
        }
    }
}
