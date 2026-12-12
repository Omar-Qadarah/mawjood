<?php

namespace App\Http\Requests\Api\V1\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Rules\LocalizedName;
use App\Support\PharmacyPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

abstract class PharmacyDetailsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->isMethod('POST') || $this->isMethod('PATCH')) {
            foreach (['opening_hours', 'insurer_ids'] as $field) {
                if (is_string($this->input($field)) && str_starts_with($this->header('Content-Type', ''), 'multipart/form-data')) {
                    $decoded = json_decode($this->input($field), true);
                    if (is_array($decoded)) {
                        $this->merge([$field => $decoded]);
                    }
                }
            }
        }

        if (! is_string($this->input('phone'))) {
            return;
        }

        $this->merge(['phone' => PharmacyPhone::normalize($this->input('phone'))]);
    }

    public function rules(): array
    {
        $pharmacy = $this->route('pharmacy');
        $required = $pharmacy ? ['sometimes', 'required'] : ['required'];
        $license = Rule::unique('pharmacies', 'license_no');
        if ($pharmacy) {
            $license->ignore($pharmacy);
        }

        return [
            'name_ar' => [...$required, 'string', 'max:150', LocalizedName::ARABIC],
            'name_en' => [...$required, 'string', 'max:150', LocalizedName::ENGLISH],
            'license_no' => [...$required, 'string', 'max:100', $license],
            'phone' => ['sometimes', 'nullable', 'string', 'regex:'.PharmacyPhone::PATTERN],
            'email' => ['sometimes', 'nullable', 'email', 'max:190'],
            'address' => [...$required, 'string', 'max:255'],
            'governorate' => ['sometimes', 'required', 'string', Rule::in(array_keys(config('jordan')))],
            'city' => [...$required, 'string', 'max:100'],
            'latitude' => [...$required, 'numeric', 'between:29,33.5'],
            'longitude' => [...$required, 'numeric', 'between:34.9,39.4'],
            'opening_hours' => ['sometimes', 'nullable', 'array', 'list', 'max:100'],
            'opening_hours.*' => ['required', 'array:day,date,opens_at,closes_at'],
            'opening_hours.*.day' => ['required_without:opening_hours.*.date', 'prohibits:opening_hours.*.date',
                Rule::in(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'])],
            'opening_hours.*.date' => ['required_without:opening_hours.*.day', 'date_format:Y-m-d'],
            'opening_hours.*.opens_at' => ['required', 'date_format:H:i'],
            'opening_hours.*.closes_at' => ['bail', 'required', 'regex:/^(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/D',
                function (string $attribute, string $value, \Closure $fail): void {
                    $opening = $this->input(str_replace('.closes_at', '.opens_at', $attribute));
                    if (is_string($opening) && preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D', $opening) && $value <= $opening) {
                        $fail('The closing time must be after the opening time.');
                    }
                }],
            'status' => ['sometimes', Rule::enum(PharmacyStatus::class)],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $pharmacy = $this->route('pharmacy');
                if ($this->hasAny(['governorate', 'city'])) {
                    $governorate = $this->input('governorate', $pharmacy?->governorate);
                    $city = $this->input('city', $pharmacy?->city);
                    $places = config('jordan');
                    if ($governorate !== null && ! in_array($city, $places[$governorate]['cities'], true)) {
                        $validator->errors()->add('city', 'Choose a city in the selected governorate.');
                    }
                }

                $byDay = [];
                foreach ($this->input('opening_hours') ?? [] as $slot) {
                    $byDay[$slot['day'] ?? $slot['date']][] = $slot;
                }
                foreach ($byDay as $slots) {
                    usort($slots, fn (array $first, array $second) => $first['opens_at'] <=> $second['opens_at']);
                    $lastClose = '';
                    foreach ($slots as $slot) {
                        if ($slot['opens_at'] < $lastClose) {
                            $validator->errors()->add('opening_hours', 'Opening time slots on the same day cannot overlap.');

                            return;
                        }
                        $lastClose = $slot['closes_at'];
                    }
                }
            },
        ];
    }

    public static function insurerRules(bool $required = false): array
    {
        return [
            'insurer_ids' => [$required ? 'present' : 'sometimes', 'array', 'list', 'max:100'],
            'insurer_ids.*' => ['required', 'integer', 'distinct', Rule::exists('insurance_companies', 'id')->where('is_active', true)],
        ];
    }

    public function messages(): array
    {
        return [
            'name_ar.regex' => 'Enter the Arabic name using Arabic letters.',
            'name_en.regex' => 'Enter the English name using English letters.',
            'phone.regex' => 'Enter a Jordanian mobile or landline number, such as 079 123 4567 or 06 123 4567.',
        ];
    }
}
