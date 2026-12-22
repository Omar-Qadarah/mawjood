<?php

namespace App\Actions\Medicine;

use App\Models\ActiveIngredient;
use App\Models\Medicine;
use Illuminate\Support\LazyCollection;

final class ResolveMedicineSearchName
{
    private const FORM = 'tablets?|tabs?|capsules?|caps?|suspension|syrup|cream|gel|drops?|[اأإآ]قراص|قرص|كبسولات?|كبسول[ةه]|شراب|كريم|معلق(?:\s+فموي)?|مرهم|جل|شامبو|بخاخ(?:\s+(?:للاستنشاق|[أا]نفي(?:\s+محدد\s+الجرع[ةه])?))?';

    private const VOWELS = 'aeiou';

    public function execute(?string $suggestion, string $search): ?string
    {
        $hint = $this->normalize(preg_replace('/\A(?:medicine|drug|دواء)\s+/iu', '', $suggestion ?? ''));
        $clauses = preg_split('/\s+(?:and|or|و|أو|او)\s+|[,،&]/iu', $search);
        $clauses = array_filter(array_map(fn (string $clause) => $this->normalize($clause), $clauses));
        $search = $this->normalize($search);
        // A translated model hint should not hide an explicit Arabic catalog name.
        $search = preg_replace('/\Aعندكم (?=\p{Arabic})/u', '', $search);
        if ($search === '') {
            return null;
        }

        $words = explode(' ', $search);
        $singleWord = count($words) === 1;
        $bestScore = null;
        $matches = [];
        $namedClauses = [];

        foreach ($this->names() as $name) {
            $candidate = $this->normalize($name);
            if ($candidate === '') {
                continue;
            }

            if (count($clauses) > 1 && count($namedClauses) < 2 && preg_match('/\p{L}/u', $candidate)) {
                foreach (array_diff_key($clauses, $namedClauses) as $index => $clause) {
                    if (str_contains(" $clause ", " $candidate ") || $this->nameVariantScore($candidate, $clause) !== null) {
                        $namedClauses[$index] = true;
                    }
                }
            }

            // A full-input catalog match takes precedence over names found inside a phrase.
            $variant = $this->nameVariantScore($candidate, $search);
            if ($variant !== null) {
                $score = [0, $variant, 0];
            } else {
                if (! $singleWord && ! $this->matchesHint($candidate, $hint)) {
                    continue;
                }

                $size = substr_count($candidate, ' ') + 1;
                $distance = $this->phraseDistance($candidate, $words, $size);
                if ($distance === null) {
                    continue;
                }

                $score = [1, -$size, $distance];
            }

            if ($bestScore === null || $score < $bestScore) {
                $bestScore = $score;
                $matches = [];
            }

            if ($score === $bestScore) {
                $matches[$candidate] ??= $name;
            }
        }

        $candidate = array_key_first($matches);

        if (count($matches) !== 1 || ($bestScore[0] !== 0 && count($namedClauses) > 1)) {
            return null;
        }

        return $bestScore[0] === 0 || $this->matchesHint($candidate, $hint) ? reset($matches) : null;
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
        return $hint !== '' && (str_contains(" $hint ", " $candidate ") || $this->difference($candidate, $hint) !== null);
    }

    private function phraseDistance(string $candidate, array $words, int $size): ?int
    {
        $best = null;
        $wordCount = count($words);
        for ($width = max(1, $size - 1); $width <= min($wordCount, $size + 1); $width++) {
            for ($start = 0; $start + $width <= $wordCount; $start++) {
                $phrase = implode(' ', array_slice($words, $start, $width));
                $distance = $width === $size ? $this->difference($candidate, $phrase) : $this->nameVariantScore($candidate, $phrase);
                if ($distance === 0) {
                    return 0;
                }
                if ($distance !== null && ($best === null || $distance < $best)) {
                    $best = $distance;
                }
            }
        }

        return $best;
    }

    private function difference(string $candidate, string $input): ?int
    {
        $variant = $this->nameVariantScore($candidate, $input);
        if ($variant !== null) {
            return $variant;
        }

        $length = mb_strlen($candidate);
        $inputLength = mb_strlen($input);
        $limit = $length >= 7 ? 2 : 1;
        if ($length < 5 || abs($length - $inputLength) > $limit || preg_match('/\p{N}/u', $candidate.$input)) {
            return null;
        }

        // Give each Unicode character one byte so a spelling edit costs the same in Arabic and English.
        $alphabet = array_values(array_unique(mb_str_split($candidate.$input)));
        $encoding = array_combine($alphabet, array_map(chr(...), array_keys($alphabet)));
        $candidateBytes = strtr($candidate, $encoding);
        $inputBytes = strtr($input, $encoding);
        $distance = levenshtein($candidateBytes, $inputBytes);
        if ($distance === 2 && $length === $inputLength && $this->isAdjacentSwap($candidateBytes, $inputBytes)) {
            $distance = 1;
        }

        return $distance <= $limit ? $distance + 2 : null;
    }

    private function nameVariantScore(string $candidate, string $input): ?int
    {
        if ($candidate === $input) {
            return 0;
        }

        $candidate = str_replace(' ', '', $candidate);
        $input = str_replace(' ', '', $input);
        if ($candidate === $input && preg_match('/\A\p{L}{5,}\z/u', $candidate)) {
            return 1;
        }

        return $this->omitsOnlyVowels($candidate, $input) || $this->omitsArabicAlef($candidate, $input)
            || $this->hasExtraRepeatedLetters($candidate, $input) ? 2 : null;
    }

    private function omitsArabicAlef(string $candidate, string $input): bool
    {
        $length = mb_strlen($input);
        $omitted = mb_strlen($candidate) - $length;
        if ($length < 5 || $omitted < 1 || $omitted > 2
            || ! preg_match('/\A[\x{0621}-\x{064A}]+ [\x{0621}-\x{064A}]+\z/u', "$candidate $input")) {
            return false;
        }

        $letters = mb_str_split($input);
        $index = 0;
        foreach (mb_str_split($candidate) as $letter) {
            if (($letters[$index] ?? null) === $letter) {
                $index++;
            } elseif ($letter !== 'ا') {
                return false;
            }
        }

        return $index === $length;
    }

    private function hasExtraRepeatedLetters(string $candidate, string $input): bool
    {
        $length = mb_strlen($candidate);
        $extra = mb_strlen($input) - $length;
        if ($length < 5 || $extra < 1 || $extra > 4 || ! preg_match('/\A\p{L}+ \p{L}+\z/u', "$candidate $input")) {
            return false;
        }

        $letters = mb_str_split($candidate);
        $index = 0;
        foreach (mb_str_split($input) as $letter) {
            if (($letters[$index] ?? null) === $letter) {
                $index++;
            } elseif (($letters[$index - 1] ?? null) !== $letter) {
                return false;
            }
        }

        return $index === $length;
    }

    private function omitsOnlyVowels(string $candidate, string $input): bool
    {
        $size = strlen($input);
        if ($size < 4 || $size >= strlen($candidate) || ! preg_match('/\A[a-z]+ [a-z]+\z/', "$candidate $input")
            || strlen(str_replace(str_split(self::VOWELS), '', $input)) < 4) {
            return false;
        }

        $index = 0;
        foreach (str_split($candidate) as $letter) {
            if (($input[$index] ?? null) === $letter) {
                $index++;
            } elseif (! str_contains(self::VOWELS, $letter)) {
                return false;
            }
        }

        return $index === $size;
    }

    private function isAdjacentSwap(string $candidate, string $input): bool
    {
        $index = 0;
        while ($candidate[$index] === $input[$index]) {
            $index++;
        }

        return isset($candidate[$index + 1]) && $candidate[$index] === $input[$index + 1]
            && $candidate[$index + 1] === $input[$index]
            && substr($candidate, $index + 2) === substr($input, $index + 2);
    }

    private function normalize(string $name): string
    {
        $name = strtr(mb_strtolower($name), ['أ' => 'ا', 'إ' => 'ا', 'آ' => 'ا', 'ى' => 'ي', 'ة' => 'ه', 'ـ' => '']);
        $name = preg_replace('/\p{M}+/u', '', $name);

        return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', $name));
    }
}
