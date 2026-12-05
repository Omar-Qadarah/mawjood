<?php

namespace App\Http\Controllers\Api\V1\Prescription;

use App\Actions\Prescription\ReadPrescriptionAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Prescription\ReadPrescriptionRequest;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

class ReadPrescriptionController extends Controller
{
    public function __invoke(ReadPrescriptionRequest $request, ReadPrescriptionAction $read): JsonResponse
    {
        $provider = $request->validated('provider', 'ollama');
        $model = config("services.{$provider}.prescription_model");
        $unavailable = $provider === 'gemini'
            ? 'Google Gemini is unavailable. Try local Ollama or search by medicine name.'
            : 'Prescription reading is unavailable. You can still search by medicine name.';
        abort_if($provider === 'gemini' && blank(config('services.gemini.key')), 503, $unavailable);

        $started = hrtime(true);
        $metadata = ['status' => 'failed', 'error_code' => 'provider_error'];
        try {
            try {
                $result = $read->execute($request->file('image'), $provider, $model);
            } catch (ConnectionException) {
                abort(503, $unavailable);
            } catch (RequestException $exception) {
                abort($exception->response->notFound() ? 503 : 502,
                    $unavailable);
            } catch (Throwable) {
                // Provider errors can include prescription content. Do not log the raw exception.
                abort(502, 'Could not read this photo. Try a clearer image or search by medicine name.');
            }

            $metadata = [
                'status' => 'ok',
                'input_tokens' => $result['input_tokens'],
                'output_tokens' => $result['output_tokens'],
            ];

            return response()->json(['data' => $result['medicines']], headers: ['Cache-Control' => 'private, no-store']);
        } finally {
            DB::table('ai_requests')->insert($metadata + [
                'feature' => 'prescription_read',
                'model' => $model,
                'user_id' => $request->user()->id,
                'latency_ms' => (int) ((hrtime(true) - $started) / 1_000_000),
                'created_at' => now(),
            ]);
        }
    }
}
