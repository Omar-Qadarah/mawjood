<?php

namespace App\Actions\Prescription;

use App\Integrations\Prescription\GeminiPrescriptionReader;
use App\Integrations\Prescription\OllamaPrescriptionReader;
use App\Integrations\Prescription\PrescriptionReader;
use Illuminate\Http\UploadedFile;
use RuntimeException;

class ReadPrescriptionAction
{
    public function __construct(
        private readonly GeminiPrescriptionReader $gemini,
        private readonly OllamaPrescriptionReader $ollama,
    ) {}

    private const TREATMENT_DURATION = '\p{N}+\s*(?:days?|d|weeks?|wks?|months?|أيام|ايام|يوم(?:ًا|ا)?|أسابيع|اسابيع|أسبوع|اسبوع|شهر|أشهر)\.?\s*$';

    private const STRENGTH_AMOUNT = '\p{Nd}+(?:[.٫]\p{Nd}+)?\s*(?:mg|g|mcg|µg|μg|ug|ng|ml|l|i\.?u\.?|units?|mEq|mmol|%|٪|ملغ|ملجم|مغ|مجم|غرام|جرام|غ|جم|ميكروغرام|ميكروجرام|مكغ|مل|مليلتر|ملليتر|وحد(?:ة|ات)(?:\s+دولي(?:ة|ات))?)';

    public function execute(UploadedFile $image, string $provider, string $model): array
    {
        $result = $this->reader($provider)->read($image, $model);

        $decoded = json_decode($result['text'], true);
        $rows = $decoded['medicines'] ?? null;
        if (! is_array($rows) || ! array_is_list($rows)) {
            throw new RuntimeException('Invalid prescription reading response.');
        }

        $medicines = [];
        $xFirst = $provider === 'ollama';
        foreach (array_slice($rows, 0, 12) as $medicine) {
            $printedName = $medicine['name'] ?? null;
            if (! is_string($printedName)) {
                continue;
            }

            $printedName = trim($printedName);
            if (mb_strlen($printedName) > 100 || ! preg_match("/\\A[\\p{L}\\p{M}\\p{N} .+()\\/®™'’-]*\\p{L}[\\p{L}\\p{M}\\p{N} .+()\\/®™'’-]*\\z/u", $printedName)) {
                continue;
            }
            $name = preg_replace('/^(?:tablets?|tabs?|capsules?|caps?)\.?\s+(?=\S)/iu', '', $printedName);
            $rawStrength = $medicine['strength'] ?? null;
            $printedStrength = is_string($rawStrength) && mb_strlen($rawStrength) <= 50 ? trim($rawStrength) : '';
            $strength = trim(preg_replace('/(?:^|\s*[-–—]\s*)'.self::TREATMENT_DURATION.'/iu', '', $printedStrength));
            $amount = self::STRENGTH_AMOUNT;
            // Only strip a dosage form after a complete amount, preserving ratios like "mg per tablet".
            if (preg_match("~\A($amount)\s+(?:tablets?|capsules?|أقراص|قرص|كبسولة|كبسولات)\z~iu", $strength, $match)) {
                $strength = $match[1];
            }
            $separator = '\s*(?:[/+,،]|\bper\b|لكل)\s*';
            $strength = preg_match("~\A$amount(?:$separator(?:$amount|mL|tablet|capsule|قرص|كبسولة))*\z~iu", $strength)
                ? $strength : null;
            $regions = array_values(array_filter([
                $this->textRegion($printedName, $medicine['name_box'] ?? null, $xFirst),
                $strength === $printedStrength ? $this->textRegion($strength, $medicine['strength_box'] ?? null, $xFirst) : null,
            ]));
            $medicines[] = ['name' => $name, 'strength' => $strength] + ($regions ? ['regions' => $regions] : []);
        }

        return [
            'medicines' => $medicines,
            'input_tokens' => $result['input_tokens'],
            'output_tokens' => $result['output_tokens'],
        ];
    }

    private function reader(string $provider): PrescriptionReader
    {
        return $provider === 'gemini' ? $this->gemini : $this->ollama;
    }

    private function textRegion(string $text, mixed $box, bool $xFirst): ?array
    {
        if (! is_array($box) || ! array_is_list($box) || count($box) !== 4) {
            return null;
        }
        foreach ($box as $coordinate) {
            if (! is_int($coordinate) || $coordinate < 0 || $coordinate > 1000) {
                return null;
            }
        }
        [$top, $left, $bottom, $right] = $xFirst ? [$box[1], $box[0], $box[3], $box[2]] : $box;

        return $top < $bottom && $left < $right ? ['text' => $text, 'box' => [$top, $left, $bottom, $right]] : null;
    }
}
