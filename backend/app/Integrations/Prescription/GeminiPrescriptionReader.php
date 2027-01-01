<?php

namespace App\Integrations\Prescription;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class GeminiPrescriptionReader implements PrescriptionReader
{
    public function read(UploadedFile $file, string $model): array
    {
        $image = base64_encode($file->get());
        $mimeType = $file->getMimeType();

        $response = Http::acceptJson()->withoutRedirecting()->connectTimeout(5)->timeout(45)
            ->withHeader('x-goog-api-key', config('services.gemini.key'))
            ->post("https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent", [
                'systemInstruction' => ['parts' => [['text' => PrescriptionPrompt::INSTRUCTIONS.PrescriptionPrompt::POSITION_GUIDANCE.PrescriptionPrompt::GEMINI_BOX_ORDER]]],
                'contents' => [['parts' => [
                    ['text' => 'Read the medicines in this image.'],
                    ['inlineData' => ['mimeType' => $mimeType, 'data' => $image]],
                ]]],
                'generationConfig' => [
                    'temperature' => 0,
                    'maxOutputTokens' => 1800,
                    'responseMimeType' => 'application/json',
                    'responseJsonSchema' => PrescriptionPrompt::SCHEMA,
                ],
            ])->throw()->json();

        if (data_get($response, 'candidates.0.finishReason') !== 'STOP') {
            throw new RuntimeException('Gemini did not complete prescription reading.');
        }

        return [
            'text' => collect(data_get($response, 'candidates.0.content.parts', []))
                ->reject(fn (array $part) => $part['thought'] ?? false)->pluck('text')->implode(''),
            'input_tokens' => data_get($response, 'usageMetadata.promptTokenCount'),
            'output_tokens' => data_get($response, 'usageMetadata.candidatesTokenCount'),
        ];
    }
}
