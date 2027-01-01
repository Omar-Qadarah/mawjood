<?php

namespace App\Actions\Medicine;

use Illuminate\Http\Client\HttpClientException;
use RuntimeException;

final class InterpretWithFallback
{
    public function __construct(private readonly InterpretMedicineSearchAction $interpret) {}

    /** @return array{0: ?string, 1: ?array} Last attempted model and its response. */
    public function execute(string $search, ?string $model): array
    {
        $fallback = config('services.ollama.smart_search_fallback_model');
        $match = null;
        foreach (array_unique([$model, $fallback]) as $candidate) {
            if (blank($candidate)) {
                continue;
            }

            $model = $candidate;
            try {
                $match = $this->interpret->execute($search, $model);
                break;
            } catch (HttpClientException|RuntimeException) {
                // Only provider failures warrant another attempt. A null term is a valid reply.
            }
        }

        return [$model, $match];
    }
}
