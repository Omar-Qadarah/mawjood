<?php

namespace App\Http\Requests\Api\V1\Admin;

use App\Rules\LocalizedName;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveInsuranceCompanyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $insurer = $this->route('insurer');
        $create = ! $insurer;
        $unique = function (string $column) use ($insurer) {
            $rule = Rule::unique('insurance_companies', $column);

            return $insurer ? $rule->ignore($insurer) : $rule;
        };

        return [
            'name' => [
                ...($create ? ['required_without_all:name_ar,name_en'] : ['sometimes', 'required']),
                'prohibits:name_ar,name_en', 'string', 'max:120', $unique('name'), $unique('name_ar'), $unique('name_en'),
            ],
            'name_ar' => [
                ...($create ? ['required_without:name'] : ['filled']),
                'required_with:name_en', 'string', 'max:120', LocalizedName::CATALOG_ARABIC, $unique('name_ar'), $unique('name'),
            ],
            'name_en' => [
                ...($create ? ['required_without:name'] : ['filled']),
                'required_with:name_ar', 'string', 'max:120', LocalizedName::CATALOG_ENGLISH, $unique('name_en'), $unique('name'),
            ],
            'is_active' => ['sometimes', 'required', 'boolean'],
        ];
    }
}

