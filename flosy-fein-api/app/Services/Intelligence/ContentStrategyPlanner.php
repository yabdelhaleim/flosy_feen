<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentRecommendation;
use App\Models\CreatorIntelligenceProfile;
use App\Models\User;
use App\Services\ContentStudioService;
use Carbon\Carbon;

/**
 * Deterministic Zero-AI Content Strategy Planner (Phase 4).
 * Produces data-backed format, duration bucket, angle, hook pattern, script skeleton,
 * and CTR-evaluated title candidates filtered through the Two-Axis Duplicate Gate.
 */
class ContentStrategyPlanner
{
    public function __construct(
        protected ArabicTopicNlpService $nlp,
        protected MetricNormalizationService $normalizer,
        protected OpportunityScoringService $scoring,
        protected ?PreferenceWeightService $preferences = null
    ) {
    }

    /**
     * Build non-duplicate, explainable production strategy briefs for a researched topic.
     *
     * @param  string[]  $powerKeywords
     * @param  string[]  $suggestions
     * @param  array<int, array<string, mixed>>  $marketVideos
     * @return array{
     *     opportunity: array<string, mixed>,
     *     strategy_briefs: array<int, array<string, mixed>>,
     *     filtered_duplicates_count: int
     * }
     */
    public function buildStrategyBriefs(
        ?User $user,
        string $keyword,
        array $powerKeywords,
        array $suggestions,
        array $trends,
        array $marketVideos,
        string $requestedFormat = 'all',
        ?ContentStudioService $studioService = null
    ): array {
        $history = $user ? $this->loadCreatorHistory($user->id) : [];

        $opp = $this->scoring->scoreOpportunity(
            $keyword,
            $suggestions,
            $trends,
            $marketVideos,
            $history
        );

        $targetFormat = $this->resolveRecommendedFormat($user?->id, $requestedFormat);
        $durationInfo = $user
            ? $this->resolveRecommendedDurationBucket($user->id, $targetFormat)
            : ['bucket' => $targetFormat === 'short' ? '35-55s' : '6-10m', 'source' => 'default_format'];

        $affinityInfo = $user
            ? $this->scoring->computeChannelTopicAffinity($user->id, $keyword, 'youtube', $targetFormat)
            : ['affinity' => null, 'sample_size' => 0, 'eligible' => false];

        $prefProfile = $user
            ? ($this->preferences ?? app(PreferenceWeightService::class))->computeUserPreferenceProfile($user->id)
            : null;
        $intelProfile = $user
            ? CreatorIntelligenceProfile::where('user_id', $user->id)->where('platform', 'youtube')->where('format', 'all')->first()
            : null;
        $calibratedWeights = is_array($intelProfile?->calibrated_weights_json) ? $intelProfile->calibrated_weights_json : [];

        // Select top market-validated angle + complementary angles
        $angleSkeletons = $this->buildAngleSkeletons(
            $keyword,
            $powerKeywords,
            $suggestions,
            $marketVideos,
            $targetFormat,
            $durationInfo['bucket'],
            $studioService
        );

        $corpusTitles = array_merge(
            array_column($history, 'title'),
            array_column($angleSkeletons, 'primary_title')
        );
        $corpusStats = $this->nlp->buildCorpusIdf($corpusTitles);

        $briefs = [];
        $filteredDupCount = 0;

        foreach ($angleSkeletons as $skeleton) {
            $gate = $this->nlp->evaluateDuplicateGate(
                $skeleton['primary_title'],
                $history,
                $targetFormat,
                $skeleton['angle_tag'],
                $corpusStats
            );

            if ($gate['decision'] === 'duplicate') {
                $filteredDupCount++;
                continue;
            }

            $briefReasons = $opp['reasons'];
            if ($gate['decision'] === 'fresh_angle' && $gate['matched_title']) {
                $briefReasons[] = "زاوية جديدة لموضوع قريب («{$gate['matched_title']}») — مسموح مع تغيير أسلوب التقديم.";
            }
            if ($durationInfo['source'] === 'historical_z_log') {
                $briefReasons[] = "المدة المقترحة ({$durationInfo['bucket']}) مبنية على أعلى أداء تاريخي في قناتك.";
            }
            if (!empty($affinityInfo['eligible']) && $affinityInfo['affinity'] !== null) {
                $briefReasons[] = "ملاءمة الموضوع مع جمهور قناتك (Channel Affinity): {$affinityInfo['affinity']}.";
            }
            if (!empty($calibratedWeights['bottleneck']) && $calibratedWeights['bottleneck'] === 'packaging_title_hook') {
                $briefReasons[] = 'تم ضبط أولوية التغليف والعنوان بناءً على معايرة القمع (CTR مقابل Impressions).';
            }

            $anglePrefWeight = (float) ($prefProfile['angle_weights'][$skeleton['angle_tag']] ?? 1.0);
            $topicWeight = (float) ($calibratedWeights['topic_weight'] ?? 1.0);
            $affinityBoost = (!empty($affinityInfo['eligible']) && $affinityInfo['affinity'] !== null)
                ? max(0.85, min(1.20, 1.0 + ((float) $affinityInfo['affinity'] * 0.1)))
                : 1.0;

            $rankScore = round((float) $opp['opportunity_score'] * $anglePrefWeight * $topicWeight * $affinityBoost, 2);

            $briefs[] = [
                'topic_label'           => $keyword,
                'target_format'         => $targetFormat,
                'duration_bucket'       => $durationInfo['bucket'],
                'angle_tag'             => $skeleton['angle_tag'],
                'angle_label'           => $skeleton['angle_label'],
                'hook_pattern'          => $skeleton['hook_pattern'],
                'primary_title'         => $skeleton['primary_title'],
                'title_candidates_json' => $skeleton['title_candidates'],
                'script_outline_json'   => $skeleton['script_outline'],
                'opportunity_score'     => $opp['opportunity_score'],
                'brief_rank_score'      => $rankScore,
                'preference_weight'     => $anglePrefWeight,
                'channel_affinity'      => $affinityInfo['affinity'],
                'confidence_score'      => $opp['confidence_score'],
                'demand_gated'          => $opp['demand_gated'],
                'novelty_status'        => $gate['decision'], // 'novel' | 'fresh_angle'
                'reasons_json'          => array_values(array_unique($briefReasons)),
                'tokens_json'           => [
                    'unigrams' => $this->nlp->extractContentTokens($skeleton['primary_title'])['unigrams'],
                    'bigrams'  => $this->nlp->extractContentTokens($skeleton['primary_title'])['bigrams'],
                ],
                'strategy_version'      => 'v2',
            ];
        }

        usort($briefs, fn ($a, $b) => $b['brief_rank_score'] <=> $a['brief_rank_score']);

        return [
            'opportunity'               => $opp,
            'channel_affinity'          => $affinityInfo,
            'strategy_briefs'           => $briefs,
            'filtered_duplicates_count' => $filteredDupCount,
        ];
    }

    /**
     * Load creator's recent published ContentItems + active/rejected recommendations (last 60 days)
     * so duplicate & previously rejected same-angle ideas are never re-proposed.
     *
     * @return array<int, array{title: string, angle_tag: ?string, format: ?string}>
     */
    public function loadCreatorHistory(int $userId): array
    {
        $lookbackDays = max(7, (int) config('intelligence.opportunity.history_lookback_days', 60));
        $cutoff = Carbon::now('UTC')->subDays($lookbackDays);

        $items = ContentItem::where('user_id', $userId)
            ->where('ownership_scope', 'owned')
            ->where(function ($q) use ($cutoff) {
                $q->where('published_at', '>=', $cutoff)
                    ->orWhereNull('published_at');
            })
            ->orderBy('id', 'desc')
            ->limit(50)
            ->get(['title_or_caption', 'angle_tag', 'format'])
            ->map(fn ($i) => [
                'title'     => (string) $i->title_or_caption,
                'angle_tag' => $i->angle_tag,
                'format'    => $i->format,
            ])
            ->all();

        $recs = ContentRecommendation::where('user_id', $userId)
            ->where('created_at', '>=', $cutoff)
            ->orderBy('id', 'desc')
            ->limit(50)
            ->get(['topic_label', 'edited_title', 'angle_tag', 'target_format', 'title_candidates_json'])
            ->map(function (ContentRecommendation $r) {
                $title = $r->edited_title
                    ?: ($r->title_candidates_json[0]['title'] ?? $r->topic_label);

                return [
                    'title'     => (string) $title,
                    'angle_tag' => $r->angle_tag,
                    'format'    => $r->target_format,
                ];
            })
            ->all();

        return array_values(array_merge($items, $recs));
    }

    public function resolveRecommendedFormat(?int $userId, string $requestedFormat): string
    {
        $req = strtolower(trim($requestedFormat));
        if ($req === 'shorts' || $req === 'short') {
            return 'short';
        }
        if ($req === 'long') {
            return 'long';
        }
        if ($userId === null) {
            return 'long';
        }

        $items = ContentItem::where('user_id', $userId)
            ->where('platform', 'youtube')
            ->where('ownership_scope', 'owned')
            ->whereIn('format', ['short', 'long'])
            ->whereNotNull('latest_views')
            ->orderBy('published_at', 'desc')
            ->limit(80)
            ->get(['format', 'latest_views']);

        $byFmt = ['short' => [], 'long' => []];
        foreach ($items as $it) {
            $byFmt[$it->format][] = (float) $it->latest_views;
        }

        if (count($byFmt['short']) >= 3 && count($byFmt['long']) >= 3) {
            $shortMed = $this->normalizer->median($byFmt['short']);
            $longMed = $this->normalizer->median($byFmt['long']);

            return $shortMed > ($longMed * 1.15) ? 'short' : 'long';
        }
        if (count($byFmt['short']) >= 5 && count($byFmt['long']) === 0) {
            return 'short';
        }

        return 'long';
    }

    /**
     * @return array{bucket: string, source: 'historical_z_log'|'default_format'}
     */
    public function resolveRecommendedDurationBucket(int $userId, string $targetFormat): array
    {
        $items = ContentItem::where('user_id', $userId)
            ->where('platform', 'youtube')
            ->where('ownership_scope', 'owned')
            ->where('format', '!=', 'unknown')
            ->whereNotNull('duration_sec')
            ->where('duration_sec', '>', 0)
            ->whereNotNull('latest_views')
            ->limit(60)
            ->get(['duration_sec', 'latest_views', 'format']);

        if ($items->count() < 3) {
            return [
                'bucket' => $targetFormat === 'short' ? '35-55s' : '6-10m',
                'source' => 'default_format',
            ];
        }

        $buckets = [
            '35-55s' => [],
            '1-5m'   => [],
            '5-8m'   => [],
            '8-15m'  => [],
        ];

        $allViews = $items->pluck('latest_views')->map(fn ($v) => (float) $v)->all();
        foreach ($items as $idx => $item) {
            $refs = $allViews;
            array_splice($refs, $idx, 1);
            $z = $this->normalizer->scoreAgainstReference((float) $item->latest_views, $refs)['z_log'];
            $sec = (int) $item->duration_sec;

            if ($sec <= 60) {
                $buckets['35-55s'][] = $z;
            } elseif ($sec < 300) {
                $buckets['1-5m'][] = $z;
            } elseif ($sec <= 480) {
                $buckets['5-8m'][] = $z;
            } else {
                $buckets['8-15m'][] = $z;
            }
        }

        $bestBucket = $targetFormat === 'short' ? '35-55s' : '6-10m';
        $bestMedian = -INF;
        foreach ($buckets as $label => $vals) {
            if (count($vals) >= 2) {
                $med = $this->normalizer->median($vals);
                if ($med > $bestMedian) {
                    $bestMedian = $med;
                    $bestBucket = $label;
                }
            }
        }

        return [
            'bucket' => $bestBucket,
            'source' => $bestMedian > -INF ? 'historical_z_log' : 'default_format',
        ];
    }

    /**
     * @param  string[]  $powerKeywords
     * @param  string[]  $suggestions
     * @param  array<int, array<string, mixed>>  $marketVideos
     * @return array<int, array<string, mixed>>
     */
    private function buildAngleSkeletons(
        string $keyword,
        array $powerKeywords,
        array $suggestions,
        array $marketVideos,
        string $targetFormat,
        string $durationBucket,
        ?ContentStudioService $studioService
    ): array {
        $kw1 = $powerKeywords[0] ?? '2026';
        $kw2 = $powerKeywords[1] ?? 'العملي';
        $sugg1 = $suggestions[0] ?? "{$keyword} للمبتدئين";
        $year = Carbon::now('UTC')->year;

        $candidates = [
            [
                'angle_tag'     => 'mistakes_warning',
                'angle_label'   => 'تحذير وأخطاء شائعة',
                'hook_pattern'  => 'كسر التوقع + كشف الخطأ الأخطر في أول 8 ثواني',
                'titles'        => [
                    "5 أخطاء بتدمر نتائجك في {$keyword} — وقفها فوراً!",
                    "أخطاء المبتدئين في {$keyword} وحلها بـ {$kw1}",
                ],
                'script_outline' => [
                    "0:00–0:15: اذكر أن الخطأ رقم 3 يضيع مجهود أسابيع في {$keyword}",
                    '0:15–1:30: اشرح الخطأ الأول والثاني بأمثلة واقعية',
                    "1:30–3:30: الخطأ المحوري #3 وكيف تستبدله بـ «{$kw1}»",
                    "الخاتمة ({$durationBucket}): ملخص 3 خطوات فورية + دعوة للتعليق",
                ],
            ],
            [
                'angle_tag'     => 'case_study_experiment',
                'angle_label'   => 'تجربة عملية بالأرقام',
                'hook_pattern'  => 'النتيجة النهائية بالأرقام في أول 5 ثواني (Proof-First)',
                'titles'        => [
                    "جربت {$keyword} لمدة 30 يوم — النتيجة بالأرقام الحقيقية!",
                    "تجربتي مع {$keyword} و{$kw2}: هل تستحق فعلاً؟",
                ],
                'script_outline' => [
                    '0:00–0:10: اعرض النتيجة النهائية قبل وبعد بالأرقام',
                    "0:10–1:20: نقطة البداية والتحديات مع «{$sugg1}»",
                    "1:20–3:20: نقطة التحول باستخدام {$kw1} و{$kw2}",
                    "الخاتمة ({$durationBucket}): متى تناسبك التجربة ومتى تتجنبها",
                ],
            ],
            [
                'angle_tag'     => 'how_to_tutorial',
                'angle_label'   => 'دليل عملي خطوة بخطوة',
                'hook_pattern'  => 'وعد بنتيجة واضحة في وقت محدد بدون تعقيد',
                'titles'        => [
                    "إزاي تبدأ في {$keyword} من الصفر في {$year} (خطوة بخطوة)",
                    "دليل {$sugg1} العملي باستخدام {$kw1}",
                ],
                'script_outline' => [
                    "0:00–0:15: حدد النتيجة التي سيصل لها المشاهد بعد متابعة {$keyword}",
                    '0:15–1:15: التجهيز السريع بدون أدوات معقدة',
                    "1:15–3:45: التطبيق العملي المباشر على «{$sugg1}»",
                    "الخاتمة ({$durationBucket}): أهم غلطة تتجنبها في التطبيق الأول",
                ],
            ],
            [
                'angle_tag'     => 'comparison_versus',
                'angle_label'   => 'مقارنة حاسمة لاتخاذ قرار',
                'hook_pattern'  => 'مقارنة سريعة توفر وقت أو تكلفة على المشاهد',
                'titles'        => [
                    "{$keyword}: الطريقة التقليدية مقابل الأسلوب الذكي في {$year}",
                    "الفرق الحقيقي بين {$keyword} و{$kw1} — أيهما أوفر لك؟",
                ],
                'script_outline' => [
                    '0:00–0:15: لماذا يخسر أغلب الناس وقتهم مع الأسلوب القديم',
                    '0:15–1:40: مقارنة واضحة (السرعة، التكلفة، النتيجة)',
                    "1:40–3:30: متى تختار {$kw1} بناءً على وضعك الحالي",
                    "الخاتمة ({$durationBucket}): الخلاصة في جملة واحدة قابلة للتطبيق",
                ],
            ],
        ];

        $out = [];
        foreach ($candidates as $cand) {
            $scoredTitles = [];
            foreach ($cand['titles'] as $rawTitle) {
                $ctr = $studioService
                    ? $studioService->scoreTitle($rawTitle)
                    : ['score' => 65, 'reasons' => []];
                $scoredTitles[] = [
                    'title'   => $rawTitle,
                    'score'   => $ctr['score'],
                    'reasons' => $ctr['reasons'],
                ];
            }
            usort($scoredTitles, fn ($a, $b) => $b['score'] <=> $a['score']);

            $out[] = [
                'angle_tag'        => $cand['angle_tag'],
                'angle_label'      => $cand['angle_label'],
                'hook_pattern'     => $cand['hook_pattern'],
                'primary_title'    => $scoredTitles[0]['title'],
                'title_candidates' => $scoredTitles,
                'script_outline'   => $cand['script_outline'],
            ];
        }

        return $out;
    }
}
