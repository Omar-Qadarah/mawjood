<?php

namespace App\Actions\Medicine;

use App\Models\ActiveIngredient;
use App\Models\Medicine;
use Illuminate\Support\LazyCollection;

final class ResolveMedicineSearchName
{
    private const FORM = 'tablets?|tabs?|capsules?|caps?|suspension|syrup|cream|gel|drops?|أقراص|اقراص|قرص|كبسولات?|كبسولة|شراب|كريم|معلق';

    public function execute(string $suggestion, string $search): ?string
    {
        $hint = $this->normalize(preg_replace('/\A(?:medicine|drug|دواء)\s+/iu', '', $suggestion));
        $words = explode(' ', $this->normalize($search));
        $bestScore = null;
        $matches = [];

        foreach ($this->names() as $name) {
            $candidate = $this->normalize($name);
            if ($candidate === '' || (count($words) > 1 && ! $this->matchesHint($candidate, $hint))) {
                continue;
            }

            $size = substr_count($candidate, ' ') + 1;
            $distance = $this->phraseDistance($candidate, $words, $size);
            if ($distance === null) {
                continue;
            }

            $score = [-$size, $distance];
            if ($bestScore === null || $score < $bestScore) {
                $bestScore = $score;
                $matches = [];
            }

            if ($score === $bestScore) {
                $matches[$candidate] ??= $name;
            }
        }

        $candidate = array_key_first($matches);

        return count($matches) === 1 && $this->matchesHint((string) $candidate, $hint) ? reset($matches) : null;
    }

    private function names(): LazyCollection
    {
        $medicines = Medicine::query()->publicCatalog()
            ->select('name_en', 'name_ar', 'brand_name', 'generic_name_en', 'generic_name_ar', 'barcode', 'jfda_registration_no')
            ->cursor()->flatMap(fn (Medicine $medicine) => [
                $medicine->name_en, $medicine->name_ar, $medicine->brand_name,
                $medicine->generic_name_en, $medicine->generic_name_ar, $medicine->barcode, $medicine->jfda_registration_no,
            ]);
        $ingredients = ActiveIngredient::query()
            ->whereHas('medicineIngredients.medicine', fn ($query) => $query->publicCatalog())
            ->select('name_en', 'name_ar')->cursor()->flatMap(fn (ActiveIngredient $ingredient) => [$ingredient->name_en, $ingredient->name_ar]);

        return $medicines->concat($ingredients)->filter()->flatMap(function (string $name): array {
            $name = trim($name);
            $form = self::FORM;
            $withoutForm = preg_replace("/\\A(?:$form)\\s+|\\s+(?:$form)\\.?\\z/iu", '', $name);

            return $withoutForm === $name ? [$name] : [$name, $withoutForm];
        });
    }

    private function matchesHint(string $candidate, string $hint): bool
    {
        return str_contains(" $hint ", " $candidate ") || $this->difference($candidate, $hint) !== null;
    }

    private function phraseDistance(string $candidate, array $words, int $size): ?int
    {
        $best = null;
        for ($start = 0; $start + $size <= count($words); $start++) {
            $distance = $this->difference($candidate, implode(' ', array_slice($words, $start, $size)));
            if ($distance === 0) {
                return 0;
            }
            if ($distance !== null && ($best === null || $distance < $best)) {
                $best = $distance;
            }
        }

        return $best;
    }

    private function difference(string $candidate, string $input): ?int
    {
        if ($candidate === $input) {
            return 0;
        }

        $length = mb_strlen($candidate);
        $limit = $length >= 7 ? 2 : 1;
        if ($length < 5 || abs($length - mb_strlen($input)) > $limit || preg_match('/\p{N}/u', $candidate.$input)) {
            return null;
        }

        // Give each Unicode character one byte so a spelling edit costs the same in Arabic and English.
        $alphabet = array_values(array_unique(mb_str_split($candidate.$input)));
        $encoding = array_combine($alphabet, array_map(chr(...), array_keys($alphabet)));
        $distance = levenshtein(strtr($candidate, $encoding), strtr($input, $encoding));

        return $distance <= $limit ? $distance : null;
    }

    private function normalize(string $name): string
    {
        $name = strtr(mb_strtolower($name), ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ى' => 'ي', 'ة' => 'ه', 'ـ' => '']);
        $name = preg_replace('/\p{M}+/u', '', $name);

        return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $name));
    }
}
