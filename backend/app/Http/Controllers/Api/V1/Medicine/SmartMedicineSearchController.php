<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Actions\Medicine\InterpretMedicineSearchAction;
use App\Actions\Medicine\ResolveMedicineSearchName;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\InventoryItem;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use RuntimeException;

class SmartMedicineSearchController extends Controller
{
    public function __invoke(Request $request, InterpretMedicineSearchAction $interpret,
        ResolveMedicineSearchName $resolve): AnonymousResourceCollection|JsonResponse
    {
        $model = config('services.ollama.smart_search_model');
        $started = hrtime(true);
        $metadata = ['status' => 'rejected', 'error_code' => 'invalid_input'];
        try {
            $data = Validator::make($request->all(), [
                'search' => ['required', 'string', 'max:150'],
                'page' => ['sometimes', 'integer', 'min:1', 'max:1000'],
            ])->validate();

            $fallback = config('services.ollama.smart_search_fallback_model');
            $match = null;
            foreach (array_unique([$model, $fallback]) as $candidate) {
                if (blank($candidate)) {
                    continue;
                }

                $model = $candidate;
                try {
                    $match = $interpret->execute($data['search'], $model);
                    break;
                } catch (HttpClientException|RuntimeException) {
                    // Only provider failures warrant another attempt. A null term is a valid reply.
                }
            }

            if ($match === null) {
                // Provider exceptions can contain response content. Record only a fixed error code.
                $metadata = ['status' => 'failed', 'error_code' => 'provider_error'];
                abort(502, 'Smart search is unavailable. Use the standard medicine search.');
            }

            $term = $resolve->execute($match['term'], $data['search']);
            $metadata = [
                'status' => $term !== null ? 'ok' : 'rejected',
                'error_code' => $term !== null ? null : 'no_medicine_named',
                'input_tokens' => $match['input_tokens'],
                'output_tokens' => $match['output_tokens'],
            ];
            if ($term === null) {
                return response()->json([
                    'message' => 'Enter one medicine or active ingredient name.',
                    'code' => 'no_medicine_named',
                ], 422);
            }

            $results = InventoryItem::query()->publicMedicineSearch($term, today('Asia/Amman')->toDateString())
                ->paginate(10, ['*'], 'page', $data['page'] ?? 1);

            return MedicineSearchResource::collection($results)->additional(['suggested_term' => $term]);
        } finally {
            DB::table('ai_requests')->insert($metadata + [
                'user_id' => $request->user('sanctum')?->id,
                'feature' => 'smart_search',
                'model' => $model,
                'latency_ms' => (int) ((hrtime(true) - $started) / 1_000_000),
                'created_at' => now(),
            ]);
        }
    }
}
