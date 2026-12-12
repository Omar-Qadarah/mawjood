<?php

namespace App\Actions\Pharmacy;

use Illuminate\Http\Client\HttpClientException;
use Illuminate\Support\Facades\Http;

class GeneratePharmacyReviewSummaryAction
{
    private const CHECKS = [
        'compare_overlap' => [
            'قارن السجلات المحتملة للتحقق من التكرار قبل الموافقة.',
            'Compare the possible overlaps before approval.',
        ],
        'request_contact' => [
            'تحقّق من بيانات الاتصال الناقصة قبل الموافقة.',
            'Check the missing contact details before approval.',
        ],
        'request_hours' => [
            'تحقّق من أوقات الدوام الناقصة قبل الموافقة.',
            'Check the missing opening hours before approval.',
        ],
        'verify_license_location' => [
            'تحقّق من الترخيص والموقع قبل الموافقة.',
            'Verify the licence and location before approval.',
        ],
    ];

    public function execute(array $signals, string $language = 'en'): ?string
    {
        $payload = [
            'matches' => [
                'total' => (int) $signals['match_count'],
                'name_only' => (int) $signals['name_only_count'],
                'address_only' => (int) $signals['address_only_count'],
                'name_and_address' => (int) $signals['name_and_address_count'],
            ],
            'completeness' => [
                'contact_provided' => (bool) $signals['has_contact'],
                'opening_hours_provided' => (bool) $signals['has_opening_hours'],
            ],
        ];
        $eligible = array_keys(array_filter([
            'compare_overlap' => $payload['matches']['total'] > 0,
            'request_contact' => ! $payload['completeness']['contact_provided'],
            'request_hours' => ! $payload['completeness']['opening_hours_provided'],
            'verify_license_location' => true,
        ]));

        try {
            $response = Http::acceptJson()->connectTimeout(3)->timeout(30)
                ->withoutRedirecting()->withOptions(['proxy' => ''])
                ->post('http://127.0.0.1:11434/api/chat', [
                    'model' => 'qwen2.5:1.5b',
                    'stream' => false,
                    'format' => [
                        'type' => 'object',
                        'properties' => ['priority' => ['type' => 'string', 'enum' => $eligible]],
                        'required' => ['priority'],
                        'additionalProperties' => false,
                    ],
                    'messages' => [
                        [
                            'role' => 'system',
                            'content' => 'Choose the single most useful next check for a pharmacy reviewer. When both name and address match, prioritize compare_overlap. Choose only an eligible priority from the JSON schema. Never decide whether to approve or claim to verify any fact.',
                        ],
                        ['role' => 'user', 'content' => json_encode($payload, JSON_THROW_ON_ERROR)],
                    ],
                    'options' => ['num_ctx' => 2048, 'num_predict' => 48, 'temperature' => 0],
                ])->throw()->json();
        } catch (HttpClientException) {
            return null;
        }

        $text = data_get($response, 'message.content');
        if (($response['done'] ?? false) !== true || ! is_string($text)) {
            return null;
        }

        $candidate = json_decode($text, true);
        $priority = is_array($candidate) ? ($candidate['priority'] ?? null) : null;
        if (! in_array($priority, $eligible, true)) {
            return null;
        }

        return self::CHECKS[$priority][$language === 'ar' ? 0 : 1];
    }
}
