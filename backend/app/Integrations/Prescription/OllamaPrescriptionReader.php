<?php

namespace App\Integrations\Prescription;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use RuntimeException;

final class OllamaPrescriptionReader implements PrescriptionReader
{
    public function read(UploadedFile $file, string $model): array
    {
        $image = base64_encode($file->get());

        $response = Http::acceptJson()->withoutRedirecting()->connectTimeout(3)->timeout(90)
            ->post('http://127.0.0.1:11434/api/chat', [
                'model' => $model,
                'stream' => false,
                'think' => false,
                'options' => ['temperature' => 0, 'num_ctx' => 4096, 'num_predict' => 1500],
                'messages' => [
                    ['role' => 'system', 'content' => PrescriptionPrompt::INSTRUCTIONS.PrescriptionPrompt::OLLAMA_LAYOUT_GUIDANCE.PrescriptionPrompt::POSITION_GUIDANCE.PrescriptionPrompt::OLLAMA_BOX_ORDER],
                    ['role' => 'user', 'content' => 'Read the medicines in this image.', 'images' => [$image]],
                ],
                'format' => PrescriptionPrompt::SCHEMA,
            ])->throw()->json();

        if (! ($response['done'] ?? false) || ($response['done_reason'] ?? null) !== 'stop') {
            throw new RuntimeException('Ollama did not complete prescription reading.');
        }

        return [
            'text' => data_get($response, 'message.content', ''),
            'input_tokens' => $response['prompt_eval_count'] ?? null,
            'output_tokens' => $response['eval_count'] ?? null,
        ];
    }
}
