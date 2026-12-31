<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Services\AssistantNlpEngine;

/**
 * Deterministic Arabic/English code-switching Topic NLP Engine (Phase 3).
 * Handles AR/EN boundary splitting (e.g. "بالـVANTA"), light Arabic stemming via AssistantNlpEngine,
 * 1+2-Gram Smoothed Corpus TF-IDF Cosine similarity, angle extraction, and Two-Axis Duplicate Gate.
 */
class ArabicTopicNlpService
{
    private const STOPWORDS = [
        // Arabic function words & conversational fillers
        'في', 'من', 'على', 'الي', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي',
        'و', 'او', 'أو', 'ما', 'لا', 'لم', 'لن', 'كل', 'بعد', 'قبل', 'هل', 'هو', 'هي',
        'ده', 'دي', 'دا', 'دول', 'اللي', 'الي', 'عشان', 'علشان', 'بس', 'لو', 'جدا', 'اوي',
        'ازاي', 'كيف', 'لماذا', 'ليه', 'فيديو', 'حلقه', 'اليوم', 'النهارده', 'جديد', 'بتاع',
        'اكتر', 'ممكن', 'لازم', 'انت', 'انا', 'نحن', 'لك', 'لكم', 'بين', 'حتي', 'حتى',
        'بدون', 'غير', 'خلال', 'شهر', 'اسبوع', 'يوم', 'ايام', 'دقايق', 'دقيقه', 'ثانيه', 'ثواني',
        'كامل', 'شامل', 'عملي', 'عمليه', 'حقيقي', 'حقيقيه', 'سريع', 'سريعه', 'القادم', 'مباشر',
        'صفر', 'الصفر', 'البدايه', 'مبتدئين', 'للمبتدئين', 'مبتدا', 'مبتداين', 'واحد', 'خطوه', 'بخطوه',
        // Angle/format cue words (belong on Axis 2 angle_tag, NOT Axis 1 topic)
        'شرح', 'دليل', 'طريقه', 'خطوات', 'اخطاء', 'غلطه', 'غلطات', 'تحذير', 'احذر', 'تجنب',
        'مقارنه', 'الفرق', 'مقابل', 'ضد', 'تجربه', 'تجربتي', 'جربت', 'اختبار', 'نتيجه', 'بالارقام',
        'افضل', 'اقوي', 'احسن', 'اهم', 'اسرع', 'اسرار', 'تطبيق', 'تطبيقات', 'اداه', 'ادوات',
        'برنامج', 'برامج', 'موقع', 'مواقع', 'كورس', 'ملخص', 'كتاب', 'مراجعه', 'تحدي',
        // English function & angle words
        'the', 'and', 'for', 'with', 'how', 'to', 'in', 'of', 'a', 'an', 'is', 'on',
        'you', 'your', 'this', 'that', 'from', 'vs', 'versus', 'or', 'are', 'be', 'by', 'it',
        'video', 'tutorial', 'guide', 'step', 'best', 'top', 'review', 'tested', 'mistakes',
    ];

    private const GLUED_ARABIC_PREFIXES_BEFORE_LATIN = [
        'وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'ب', 'ل', 'و', 'ف', 'ك',
    ];

    public function __construct(protected AssistantNlpEngine $assistantNlp)
    {
    }

    /**
     * Extract normalized AR/EN unigrams, bigrams, and canonical angle tag from a title or caption.
     *
     * @return array{
     *     normalized_text: string,
     *     unigrams: string[],
     *     bigrams: string[],
     *     all_terms: string[],
     *     angle_tag: string
     * }
     */
    public function extractContentTokens(string $text): array
    {
        $normalized = $this->normalizeCodeSwitchedText($text);
        $rawParts = preg_split('/\s+/u', $normalized, -1, PREG_SPLIT_NO_EMPTY) ?: [];

        $unigrams = [];
        foreach ($rawParts as $part) {
            $splitTokens = $this->splitMixedArEnToken($part);
            foreach ($splitTokens as $tok) {
                if ($tok === '' || in_array($tok, self::STOPWORDS, true)) {
                    continue;
                }

                $isArabic = preg_match('/\p{Arabic}/u', $tok) === 1;
                if ($isArabic) {
                    $clean = $this->stemTopicArabic($tok);
                    if (mb_strlen($clean, 'UTF-8') >= 2 && !in_array($clean, self::STOPWORDS, true)) {
                        $unigrams[] = $clean;
                    }
                } else {
                    if (strlen($tok) >= 2 && !ctype_digit($tok)) {
                        $unigrams[] = $tok;
                    }
                }
            }
        }

        $unigrams = array_values(array_unique($unigrams));
        $bigrams = [];
        for ($i = 0; $i < count($unigrams) - 1; $i++) {
            $bigrams[] = $unigrams[$i] . '_' . $unigrams[$i + 1];
        }
        $bigrams = array_values(array_unique($bigrams));

        return [
            'normalized_text' => $normalized,
            'unigrams'        => $unigrams,
            'bigrams'         => $bigrams,
            'all_terms'       => array_values(array_merge($unigrams, $bigrams)),
            'angle_tag'       => $this->extractAngleTag($text),
        ];
    }

    /**
     * Classify the presentation/audience angle deterministically (separate axis from topic words).
     */
    public function extractAngleTag(string $text): string
    {
        $norm = $this->assistantNlp->normalizeArabic($text);

        if (preg_match('/(مقارنه|الفرق|\bضد\b|مقابل|اوفر|افضل من|احسن من|ايهما|\bvs\b|versus|compare|difference)/u', $norm)) {
            return 'comparison_versus';
        }
        if (preg_match('/(اخطاء|غلطه|غلطات|تحذير|احذر|كارثه|توقف|وقفها|مشكله|تجنب|دمرت|تقتل|تخسر|تخرب|ترفض|تفشل|فشل|mistake|warning|avoid|stop|fail)/u', $norm)) {
            return 'mistakes_warning';
        }
        if (preg_match('/(جربت|تجربه|تجربتي|اختبار|بعد شهر|بعد اسبوع|نتيجه|بالارقام|قصه|تحدي|يوم كامل|في يوم|لمده|case study|experiment|tested|review)/u', $norm)) {
            return 'case_study_experiment';
        }
        if (preg_match('/(افضل|اقوي|احسن|اهم|اسرع|ادوات|تطبيقات|برامج|اسرار|حيل|ترشيح|ملخص|مراجعه|hacks|tools|best|top)/u', $norm)) {
            return 'listicle_tools';
        }
        if (preg_match('/(ازاي|كيف|طريقه|خطوات|خطوه|شرح|من الصفر|للمبتدئين|دليل|كورس|بدون خبره|اساسيات|نصائح|مقدمه|تحسين|تعلم|بناء|كتابه|how to|tutorial|guide|step)/u', $norm)) {
            return 'how_to_tutorial';
        }

        return 'general';
    }

    /**
     * Build Smoothed IDF dictionary over a pooled reference corpus of titles.
     *
     * @param  string[]  $corpusTitles
     * @return array{N: int, df: array<string, int>, idf: array<string, float>}
     */
    public function buildCorpusIdf(array $corpusTitles): array
    {
        $df = [];
        $n = count($corpusTitles);

        foreach ($corpusTitles as $title) {
            $parsed = $this->extractContentTokens((string) $title);
            foreach ($parsed['all_terms'] as $term) {
                $df[$term] = ($df[$term] ?? 0) + 1;
            }
        }

        $idf = [];
        foreach ($df as $term => $count) {
            $idf[$term] = log(1.0 + (($n + 1.0) / ($count + 1.0)));
        }

        return ['N' => $n, 'df' => $df, 'idf' => $idf];
    }

    /**
     * Binary TF x Smoothed Corpus IDF Cosine similarity with 1.5x bigram boost
     * and char-3-gram Jaccard fallback for ultra-short strings (<2 tokens).
     *
     * @param  array{N: int, df: array<string, int>, idf: array<string, float>}|null  $corpusStats
     */
    public function cosineSimilarity(string $textA, string $textB, ?array $corpusStats = null): float
    {
        $parsedA = $this->extractContentTokens($textA);
        $parsedB = $this->extractContentTokens($textB);

        $topicStrA = implode(' ', $parsedA['unigrams']);
        $topicStrB = implode(' ', $parsedB['unigrams']);
        $charSim = $this->charTrigramJaccard($topicStrA ?: $parsedA['normalized_text'], $topicStrB ?: $parsedB['normalized_text']);

        if (empty($parsedA['unigrams']) || empty($parsedB['unigrams'])) {
            return round($charSim, 4);
        }

        $vecSim = $this->computeWeightedCosine($parsedA, $parsedB, $corpusStats);
        if (count($parsedA['unigrams']) < 2 || count($parsedB['unigrams']) < 2) {
            return round(max($vecSim, $charSim), 4);
        }

        // Blend lexical TF-IDF Cosine with morphological character-3-gram similarity over topic tokens
        $blended = ($vecSim > 0 || $charSim >= 0.25) ? (0.75 * $vecSim + 0.25 * $charSim) : 0.0;

        return round(min(1.0, max($vecSim, $blended)), 4);
    }

    /**
     * Two-Axis Duplicate Gate: evaluates semantic topic similarity AND presentation angle/format separately.
     * Prevents false rejection of valid fresh angles on previously covered topics.
     *
     * @param  array<int, array{title: string, angle_tag?: ?string, format?: ?string}>  $historyItems
     * @param  array{N: int, df: array<string, int>, idf: array<string, float>}|null  $corpusStats
     * @return array{
     *     decision: 'duplicate'|'fresh_angle'|'novel',
     *     max_similarity: float,
     *     matched_title: ?string,
     *     candidate_angle: string,
     *     matched_angle: ?string,
     *     threshold: float
     * }
     */
    public function evaluateDuplicateGate(
        string $candidateTitle,
        array $historyItems,
        ?string $candidateFormat = null,
        ?string $candidateAngle = null,
        ?array $corpusStats = null,
        ?float $thetaOverride = null
    ): array {
        $theta = $thetaOverride ?? (float) config('intelligence.nlp.duplicate_similarity_threshold', 0.42);
        $candAngle = $candidateAngle ?? $this->extractAngleTag($candidateTitle);
        $candFmt = $candidateFormat ? strtolower(trim($candidateFormat)) : null;

        if ($corpusStats === null && !empty($historyItems)) {
            $corpus = array_merge([$candidateTitle], array_column($historyItems, 'title'));
            $corpusStats = $this->buildCorpusIdf($corpus);
        }

        $maxSim = 0.0;
        $bestItem = null;

        foreach ($historyItems as $hist) {
            $hTitle = (string) ($hist['title'] ?? '');
            if ($hTitle === '') {
                continue;
            }
            $sim = $this->cosineSimilarity($candidateTitle, $hTitle, $corpusStats);
            if ($sim > $maxSim) {
                $maxSim = $sim;
                $bestItem = $hist;
            }
        }

        if ($bestItem === null || $maxSim < $theta) {
            return [
                'decision'        => 'novel',
                'max_similarity'  => round($maxSim, 4),
                'matched_title'   => $bestItem['title'] ?? null,
                'candidate_angle' => $candAngle,
                'matched_angle'   => $bestItem ? ($bestItem['angle_tag'] ?? $this->extractAngleTag((string) $bestItem['title'])) : null,
                'threshold'       => $theta,
            ];
        }

        $histAngle = !empty($bestItem['angle_tag'])
            ? (string) $bestItem['angle_tag']
            : $this->extractAngleTag((string) $bestItem['title']);

        $histFmt = !empty($bestItem['format']) ? strtolower((string) $bestItem['format']) : null;
        $sameAngle = ($candAngle === $histAngle);
        $sameFormat = ($candFmt === null || $histFmt === null || $candFmt === 'unknown' || $histFmt === 'unknown' || $candFmt === $histFmt);

        $decision = ($sameAngle && $sameFormat) ? 'duplicate' : 'fresh_angle';

        return [
            'decision'        => $decision,
            'max_similarity'  => round($maxSim, 4),
            'matched_title'   => (string) $bestItem['title'],
            'candidate_angle' => $candAngle,
            'matched_angle'   => $histAngle,
            'threshold'       => $theta,
        ];
    }

    /**
     * Upgrade ContentStudioService::extractPowerKeywords() using stemmed AR/EN 1+2-grams cleanly.
     *
     * @param  array<int, array<string, mixed>>  $videos
     * @param  string[]  $suggestions
     * @return string[]
     */
    public function extractPowerKeywords(string $baseKeyword, array $videos, array $suggestions): array
    {
        $baseParsed = $this->extractContentTokens($baseKeyword);
        $baseTokens = $baseParsed['unigrams'];
        $weights = [];

        foreach ($suggestions as $idx => $s) {
            $parsed = $this->extractContentTokens((string) $s);
            foreach ($parsed['unigrams'] as $tok) {
                if (mb_strlen($tok, 'UTF-8') < 2 || in_array($tok, $baseTokens, true)) {
                    continue;
                }
                $weights[$tok] = ($weights[$tok] ?? 0.0) + max(2.0, 15.0 - $idx);
            }
        }

        foreach ($videos as $v) {
            $parsed = $this->extractContentTokens((string) ($v['title'] ?? ''));
            $boost = max(5.0, min(40.0, ((float) ($v['opportunity_score'] ?? 20)) / 2.0));
            foreach ($parsed['unigrams'] as $tok) {
                if (mb_strlen($tok, 'UTF-8') < 2 || in_array($tok, $baseTokens, true)) {
                    continue;
                }
                $weights[$tok] = ($weights[$tok] ?? 0.0) + $boost;
            }
        }

        arsort($weights);

        return array_slice(array_keys($weights), 0, 10);
    }

    /**
     * Populate tokens_json and angle_tag cleanly on a stored ContentItem record.
     */
    public function tagContentItem(ContentItem $item): ContentItem
    {
        $parsed = $this->extractContentTokens((string) $item->title_or_caption);
        $item->tokens_json = [
            'unigrams' => $parsed['unigrams'],
            'bigrams'  => $parsed['bigrams'],
        ];
        $item->angle_tag = $parsed['angle_tag'];
        $item->save();

        return $item;
    }

    /**
     * Offline calibration helper: tunes theta_high on validation pairs maximizing Macro-F1
     * across ['duplicate', 'fresh_angle', 'novel'], and evaluates blind test split vs legacy str_contains baseline.
     *
     * @param  array<int, array{title_a: string, title_b: string, format_a?: string, format_b?: string, label: string}>  $labeledPairs
     * @return array<string, mixed>
     */
    public function calibrateAndEvaluatePairs(array $labeledPairs): array
    {
        $n = count($labeledPairs);
        if ($n < 10) {
            return ['eligible' => false, 'pair_count' => $n];
        }

        // Deterministic interleaved 50/50 split across balanced labels
        $val = [];
        $test = [];
        foreach ($labeledPairs as $idx => $pair) {
            if ($idx % 2 === 0) {
                $val[] = $pair;
            } else {
                $test[] = $pair;
            }
        }

        $corpus = [];
        foreach ($labeledPairs as $p) {
            $corpus[] = $p['title_a'];
            $corpus[] = $p['title_b'];
        }
        $corpusStats = $this->buildCorpusIdf($corpus);

        $bestTheta = 0.22;
        $bestValF1 = -1.0;

        for ($t = 0.14; $t <= 0.601; $t += 0.02) {
            $theta = round($t, 2);
            $preds = [];
            $truth = [];
            foreach ($val as $pair) {
                $gate = $this->evaluateDuplicateGate(
                    $pair['title_b'],
                    [['title' => $pair['title_a'], 'format' => $pair['format_a'] ?? 'long']],
                    $pair['format_b'] ?? 'long',
                    null,
                    $corpusStats,
                    $theta
                );
                $preds[] = $gate['decision'];
                $truth[] = $pair['label'];
            }
            $f1 = $this->computeMacroF1($truth, $preds, ['duplicate', 'fresh_angle', 'novel']);
            if ($f1 > $bestValF1) {
                $bestValF1 = $f1;
                $bestTheta = $theta;
            }
        }

        // Blind test evaluation: V2 NLP Two-Axis vs Legacy str_contains word-overlap heuristic
        $testTruth = [];
        $v2Preds = [];
        $legacyPreds = [];

        foreach ($test as $pair) {
            $testTruth[] = $pair['label'];

            $gate = $this->evaluateDuplicateGate(
                $pair['title_b'],
                [['title' => $pair['title_a'], 'format' => $pair['format_a'] ?? 'long']],
                $pair['format_b'] ?? 'long',
                null,
                $corpusStats,
                $bestTheta
            );
            $v2Preds[] = $gate['decision'];

            $legacyPreds[] = $this->legacyWordOverlapClassify($pair['title_a'], $pair['title_b']);
        }

        return [
            'eligible'             => true,
            'total_pairs'          => $n,
            'validation_count'     => count($val),
            'test_count'           => count($test),
            'best_theta'           => $bestTheta,
            'validation_macro_f1'  => round($bestValF1, 4),
            'test_v2_macro_f1'     => round($this->computeMacroF1($testTruth, $v2Preds, ['duplicate', 'fresh_angle', 'novel']), 4),
            'test_legacy_macro_f1' => round($this->computeMacroF1($testTruth, $legacyPreds, ['duplicate', 'fresh_angle', 'novel']), 4),
        ];
    }

    private function normalizeCodeSwitchedText(string $text): string
    {
        $norm = $this->assistantNlp->normalizeArabic($text);
        // Strip tatweel and replace punctuation with spaces (keep Arabic, ASCII alphanumeric)
        $norm = str_replace('ـ', ' ', $norm);
        $norm = preg_replace('/[^\p{Arabic}a-z0-9\s]+/u', ' ', $norm) ?? $norm;

        return trim(preg_replace('/\s+/u', ' ', $norm) ?? $norm);
    }

    /**
     * Split mixed Arabic/Latin script boundaries like "بالـVANTA" -> "بال vanta" -> ["vanta"].
     *
     * @return string[]
     */
    private function splitMixedArEnToken(string $token): array
    {
        // Insert space on Arabic <-> Latin script boundaries
        $spaced = preg_replace('/([\p{Arabic}])([a-z0-9])/u', '$1 $2', $token) ?? $token;
        $spaced = preg_replace('/([a-z0-9])([\p{Arabic}])/u', '$1 $2', $spaced) ?? $spaced;
        $parts = preg_split('/\s+/u', trim($spaced), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        $out = [];
        for ($i = 0; $i < count($parts); $i++) {
            $curr = $parts[$i];
            if (
                in_array($curr, self::GLUED_ARABIC_PREFIXES_BEFORE_LATIN, true)
                && isset($parts[$i + 1])
                && preg_match('/^[a-z0-9]+$/', $parts[$i + 1])
            ) {
                continue; // Drop glued Arabic preposition/article directly preceding English token
            }
            $out[] = $curr;
        }

        return $out;
    }

    /**
     * @param  array{unigrams: string[], bigrams: string[]}  $parsedA
     * @param  array{unigrams: string[], bigrams: string[]}  $parsedB
     */
    private function computeWeightedCosine(array $parsedA, array $parsedB, ?array $corpusStats): float
    {
        $vecA = $this->buildVector($parsedA, $corpusStats);
        $vecB = $this->buildVector($parsedB, $corpusStats);

        if (empty($vecA) || empty($vecB)) {
            return 0.0;
        }

        $dot = 0.0;
        foreach ($vecA as $term => $wA) {
            if (isset($vecB[$term])) {
                $dot += $wA * $vecB[$term];
            }
        }

        $normA = sqrt(array_sum(array_map(fn ($w) => $w * $w, $vecA)));
        $normB = sqrt(array_sum(array_map(fn ($w) => $w * $w, $vecB)));

        if ($normA <= 0.0 || $normB <= 0.0) {
            return 0.0;
        }

        return min(1.0, $dot / ($normA * $normB));
    }

    /**
     * @param  array{unigrams: string[], bigrams: string[]}  $parsed
     * @return array<string, float>
     */
    private function buildVector(array $parsed, ?array $corpusStats): array
    {
        $bigramWeight = (float) config('intelligence.nlp.bigram_weight', 0.55);
        $defaultIdf = $corpusStats ? log(1.0 + (($corpusStats['N'] + 1.0) / 1.0)) : 1.0;
        $vec = [];

        foreach ($parsed['unigrams'] as $term) {
            $idf = $corpusStats['idf'][$term] ?? $defaultIdf;
            $vec[$term] = 1.0 * $idf;
        }

        foreach ($parsed['bigrams'] as $term) {
            $idf = $corpusStats['idf'][$term] ?? $defaultIdf;
            $vec[$term] = $bigramWeight * $idf;
        }

        return $vec;
    }

    /**
     * Topic stemmer layered on top of AssistantNlpEngine::lightStem() to normalize Arabic
     * prefixes/suffixes (e.g., "الميزانيه" -> "ميزان", "البرمجه" -> "برمج", "الادخار" -> "ادخار").
     */
    private function stemTopicArabic(string $word): string
    {
        if (in_array($word, self::STOPWORDS, true)) {
            return $word;
        }

        $w = $word;
        foreach (['وال', 'بال', 'كال', 'فال', 'لل', 'ل', 'ال', 'ب'] as $pre) {
            if (str_starts_with($w, $pre) && mb_strlen($w, 'UTF-8') - mb_strlen($pre, 'UTF-8') >= 4) {
                $w = mb_substr($w, mb_strlen($pre, 'UTF-8'), null, 'UTF-8');
                break;
            }
        }

        // Strip common multi-char Arabic endings (nisba -يه, plural -ات/-ين/-ون, verbal -تك/-هم)
        foreach (['يه', 'ات', 'ون', 'ين', 'ني', 'ها', 'هم', 'كم', 'نا', 'تك', 'ه'] as $suf) {
            if (str_ends_with($w, $suf) && mb_strlen($w, 'UTF-8') - mb_strlen($suf, 'UTF-8') >= 3) {
                $w = mb_substr($w, 0, mb_strlen($w, 'UTF-8') - mb_strlen($suf, 'UTF-8'), 'UTF-8');
                break;
            }
        }

        // Apply AssistantNlpEngine's shared lightStem for any remaining inflection
        $w = $this->assistantNlp->lightStem($w);

        return mb_strlen($w, 'UTF-8') >= 3 ? $w : $word;
    }

    private function charTrigramJaccard(string $a, string $b): float
    {
        $triA = $this->charTrigrams($a);
        $triB = $this->charTrigrams($b);

        if (empty($triA) || empty($triB)) {
            return 0.0;
        }

        $inter = count(array_intersect($triA, $triB));
        $union = count(array_unique(array_merge($triA, $triB)));

        return $union > 0 ? $inter / $union : 0.0;
    }

    /**
     * @return string[]
     */
    private function charTrigrams(string $text): array
    {
        $clean = str_replace(' ', '', $text);
        $chars = preg_split('//u', $clean, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if (count($chars) < 3) {
            return $clean !== '' ? [$clean] : [];
        }

        $grams = [];
        for ($i = 0; $i <= count($chars) - 3; $i++) {
            $grams[] = $chars[$i] . $chars[$i + 1] . $chars[$i + 2];
        }

        return array_values(array_unique($grams));
    }

    private function legacyWordOverlapClassify(string $titleA, string $titleB): string
    {
        $aLower = mb_strtolower($titleA);
        $words = preg_split('/\s+/u', mb_strtolower($titleB)) ?: [];
        $overlap = 0;
        foreach ($words as $w) {
            if (mb_strlen($w) >= 4 && str_contains($aLower, $w)) {
                $overlap++;
            }
        }

        // Legacy matcher has zero angle awareness -> predicts either duplicate or novel
        return $overlap >= 2 ? 'duplicate' : 'novel';
    }

    /**
     * @param  string[]  $truth
     * @param  string[]  $preds
     * @param  string[]  $classes
     */
    private function computeMacroF1(array $truth, array $preds, array $classes): float
    {
        $sumF1 = 0.0;
        foreach ($classes as $cls) {
            $tp = 0;
            $fp = 0;
            $fn = 0;
            foreach ($truth as $i => $t) {
                $p = $preds[$i] ?? '';
                if ($t === $cls && $p === $cls) {
                    $tp++;
                } elseif ($t !== $cls && $p === $cls) {
                    $fp++;
                } elseif ($t === $cls && $p !== $cls) {
                    $fn++;
                }
            }
            $prec = ($tp + $fp) > 0 ? $tp / ($tp + $fp) : 0.0;
            $rec = ($tp + $fn) > 0 ? $tp / ($tp + $fn) : 0.0;
            $f1 = ($prec + $rec) > 0 ? (2.0 * $prec * $rec) / ($prec + $rec) : 0.0;
            $sumF1 += $f1;
        }

        return $sumF1 / max(1, count($classes));
    }
}
