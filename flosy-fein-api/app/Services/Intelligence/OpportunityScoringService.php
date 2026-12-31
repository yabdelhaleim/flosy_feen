<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use Carbon\Carbon;

/**
 * Non-compensatory Demand-Gated Opportunity Scoring Engine (Phase 4).
 * Enforces strict separation between Demand (Autocomplete/Trends), Breakout (market residuals),
 * Supply Gap (recent upload density), and Channel Gap / Time-Decayed Affinity (creator history).
 */
class OpportunityScoringService
{
    public function __construct(
        protected ArabicTopicNlpService $nlp,
        protected MetricNormalizationService $normalizer
    ) {
    }

    /**
     * Compute explainable opportunity score (0..100) and confidence (0..100).
     *
     * @param  string[]  $suggestions  YouTube Autocomplete suggestions (Demand source ONLY)
     * @param  array<int, array<string, mixed>>  $trends  Google Trends entries (Demand source ONLY)
     * @param  array<int, array<string, mixed>>  $marketVideos  Market videos with views/subs/age (Breakout & Supply ONLY)
     * @param  array<int, array<string, mixed>>  $creatorHistory  Creator's own titles/items (Channel Gap ONLY)
     * @return array{
     *     opportunity_score: float,
     *     confidence_score: int,
     *     demand_gated: bool,
     *     mode: 'full_api_v3'|'free_feeds',
     *     breakdown: array<string, float|null>,
     *     reasons: string[]
     * }
     */
    public function scoreOpportunity(
        string $keyword,
        array $suggestions,
        array $trends,
        array $marketVideos,
        array $creatorHistory = [],
        string $mode = 'free_feeds'
    ): array {
        // 1. Search Demand D in [0, 1] — strictly Autocomplete + Google Trends (ZERO views data).
        $demand = $this->computeSearchDemand($keyword, $suggestions, $trends);
        $demandGateMin = (float) config('intelligence.opportunity.demand_gate_min', 0.15);
        $gamma = (float) config('intelligence.opportunity.demand_gamma', 1.2);

        $reasons = [];

        // Non-Compensatory Demand Gate: 0 or sub-threshold demand forces Opportunity = 0.0
        if ($demand <= 0.0 || $demand < $demandGateMin) {
            return [
                'opportunity_score' => 0.0,
                'confidence_score'  => $demand <= 0.0 ? 25 : 40,
                'demand_gated'      => true,
                'mode'              => !empty($marketVideos) ? 'full_api_v3' : 'free_feeds',
                'breakdown'         => [
                    'demand'      => round($demand, 4),
                    'breakout'    => null,
                    'supply_gap'  => null,
                    'channel_gap' => null,
                ],
                'reasons' => [
                    $demand <= 0.0
                        ? 'مؤشر بحث الجمهور صفر حالياً (لا توجد اقتراحات بحث أو ترند مرتبط)، لذلك تقييم الفرصة = 0.'
                        : 'مؤشر الطلب البحثي أقل من الحد الأدنى المطلوب، نوصي باختيار كلمة بحث أوضح.',
                ],
            ];
        }

        $reasons[] = sprintf('طلب بحثي نشط: %d اقتراح بحث حي في يوتيوب.', count($suggestions));

        $hasMarketData = !empty($marketVideos);
        $breakout = $hasMarketData ? $this->computeBreakoutScore($marketVideos) : null;
        $supplyGap = $hasMarketData ? $this->computeSupplyGap($marketVideos) : null;
        $channelGap = $this->computeChannelGap($keyword, $creatorHistory);

        $weights = config('intelligence.opportunity.weights', [
            'breakout'    => 0.40,
            'supply_gap'  => 0.30,
            'channel_gap' => 0.30,
        ]);

        $available = [];
        if ($breakout !== null) {
            $available['breakout'] = [$breakout, (float) ($weights['breakout'] ?? 0.40)];
            if ($breakout >= 0.55) {
                $reasons[] = 'مؤشر تفوّق القنوات الصغيرة (Breakout) مرتفع في نتائج السوق.';
            }
        }
        if ($supplyGap !== null) {
            $available['supply_gap'] = [$supplyGap, (float) ($weights['supply_gap'] ?? 0.30)];
            if ($supplyGap >= 0.50) {
                $reasons[] = 'تشبّع المنافسة منخفض نسبياً في آخر 30 يوم (فجوة عرض متاحة).';
            }
        }
        $available['channel_gap'] = [$channelGap, (float) ($weights['channel_gap'] ?? 0.30)];
        if ($channelGap >= 0.60) {
            $reasons[] = 'موضوع غير مغطّى بكثافة في قناتك مؤخراً (فرصة توسيع جديدة).';
        }

        $weightSum = array_sum(array_map(fn ($pair) => $pair[1], $available));
        $weightedSubScore = 0.0;
        foreach ($available as [$val, $w]) {
            $normalizedW = $weightSum > 0 ? ($w / $weightSum) : 0.0;
            $weightedSubScore += $normalizedW * $val;
        }

        $rawOpp = pow($demand, $gamma) * $weightedSubScore;
        $oppScore = round(max(1.0, min(99.0, $rawOpp * 100.0)), 2);

        // Confidence scoring: capped cleanly in free_feeds mode without market view data
        $confidence = $hasMarketData
            ? (int) min(95, 50 + min(30, count($marketVideos) * 3) + (count($suggestions) >= 5 ? 15 : 5))
            : (int) min(45, 25 + min(20, count($suggestions) * 2));

        if (!$hasMarketData) {
            $reasons[] = 'وضع البيانات المجانية: تم استبعاد أبعاد التفوّق والمنافسة وتحديد سقف الثقة عند 45%.';
        }

        return [
            'opportunity_score' => $oppScore,
            'confidence_score'  => $confidence,
            'demand_gated'      => false,
            'mode'              => $hasMarketData ? 'full_api_v3' : 'free_feeds',
            'breakdown'         => [
                'demand'      => round($demand, 4),
                'breakout'    => $breakout !== null ? round($breakout, 4) : null,
                'supply_gap'  => $supplyGap !== null ? round($supplyGap, 4) : null,
                'channel_gap' => round($channelGap, 4),
            ],
            'reasons' => $reasons,
        ];
    }

    /**
     * Time-decayed Channel-Topic Affinity over creator's published ContentItems (half-life = 6 months).
     * Requires >= 10 published items in that (platform x format) bucket to avoid noisy extrapolations.
     *
     * @return array{affinity: ?float, sample_size: int, eligible: bool}
     */
    public function computeChannelTopicAffinity(int $userId, string $topicText, string $platform = 'youtube', ?string $format = null): array
    {
        $query = ContentItem::where('user_id', $userId)
            ->where('platform', $platform)
            ->where('ownership_scope', 'owned')
            ->whereNotNull('latest_views')
            ->whereNotNull('published_at');

        if ($format !== null && $format !== 'unknown' && $format !== 'all') {
            $query->where('format', $format);
        } else {
            $query->where('format', '!=', 'unknown');
        }

        $items = $query->orderBy('published_at', 'desc')->limit(60)->get();
        $n = $items->count();

        if ($n < 10) {
            return ['affinity' => null, 'sample_size' => $n, 'eligible' => false];
        }

        $viewsList = $items->pluck('latest_views')->map(fn ($v) => (float) $v)->all();
        $now = Carbon::now('UTC');
        $halfLife = max(1.0, (float) config('intelligence.opportunity.affinity_half_life_months', 6.0));
        $lambda = log(2.0) / $halfLife;

        $corpusStats = $this->nlp->buildCorpusIdf(
            array_merge([$topicText], $items->pluck('title_or_caption')->all())
        );

        $scored = [];
        foreach ($items as $idx => $item) {
            $refs = $viewsList;
            array_splice($refs, $idx, 1);
            $normStats = $this->normalizer->scoreAgainstReference((float) $item->latest_views, $refs);
            $sim = $this->nlp->cosineSimilarity($topicText, (string) $item->title_or_caption, $corpusStats);
            if ($sim <= 0.05) {
                continue;
            }
            $ageMonths = max(0.0, ($now->getTimestamp() - $item->published_at->getTimestamp()) / (30.0 * 86400.0));
            $decay = exp(-$lambda * $ageMonths);

            $scored[] = [
                'sim'    => $sim,
                'weight' => $sim * $decay,
                'z_log'  => $normStats['z_log'],
            ];
        }

        if (empty($scored)) {
            return ['affinity' => 0.0, 'sample_size' => $n, 'eligible' => true];
        }

        usort($scored, fn ($a, $b) => $b['sim'] <=> $a['sim']);
        $top5 = array_slice($scored, 0, 5);

        $num = 0.0;
        $den = 1e-6;
        foreach ($top5 as $row) {
            $num += $row['weight'] * $row['z_log'];
            $den += $row['weight'];
        }

        return [
            'affinity'    => round($num / $den, 3),
            'sample_size' => $n,
            'eligible'    => true,
        ];
    }

    /**
     * @param  string[]  $suggestions
     * @param  array<int, array<string, mixed>>  $trends
     */
    private function computeSearchDemand(string $keyword, array $suggestions, array $trends): float
    {
        $suggCount = count($suggestions);
        $suggScore = min(1.0, $suggCount / 10.0);

        $trendMatch = 0.0;
        if (!empty($trends)) {
            foreach ($trends as $t) {
                $tTitle = (string) ($t['title'] ?? '');
                if ($tTitle !== '' && $this->nlp->cosineSimilarity($keyword, $tTitle) >= 0.14) {
                    $trendMatch = 0.25;
                    break;
                }
            }
        }

        if ($suggCount === 0 && $trendMatch === 0.0) {
            return 0.0;
        }

        return min(1.0, (0.80 * $suggScore) + $trendMatch);
    }

    /**
     * @param  array<int, array<string, mixed>>  $marketVideos
     */
    private function computeBreakoutScore(array $marketVideos): float
    {
        $breakoutValues = [];
        foreach ($marketVideos as $v) {
            $views = max(0.0, (float) ($v['views'] ?? 0));
            $subs = max(100.0, (float) ($v['channel_subs'] ?? 100));
            $outlier = $views / $subs;
            // Sigmoid-like bounded scaling on log outlier ratio
            $breakoutValues[] = min(1.0, log(1.0 + $outlier) / log(1.0 + 10.0));
        }

        if (empty($breakoutValues)) {
            return 0.0;
        }

        return $this->normalizer->median($breakoutValues);
    }

    /**
     * @param  array<int, array<string, mixed>>  $marketVideos
     */
    private function computeSupplyGap(array $marketVideos): float
    {
        $recentCutoff = Carbon::now('UTC')->subDays(30);
        $recentCount = 0;

        foreach ($marketVideos as $v) {
            if (!empty($v['published_at'])) {
                try {
                    if (Carbon::parse((string) $v['published_at'])->gte($recentCutoff)) {
                        $recentCount++;
                    }
                } catch (\Throwable) {
                }
            }
        }

        $saturation = min(1.0, $recentCount / max(1, count($marketVideos)));

        return max(0.0, 1.0 - (0.65 * $saturation));
    }

    /**
     * @param  array<int, array<string, mixed>>  $creatorHistory
     */
    private function computeChannelGap(string $keyword, array $creatorHistory): float
    {
        if (empty($creatorHistory)) {
            return 1.0;
        }

        $titles = array_filter(array_map(fn ($h) => is_array($h) ? (string) ($h['title'] ?? '') : (string) $h, $creatorHistory));
        if (empty($titles)) {
            return 1.0;
        }

        $corpus = $this->nlp->buildCorpusIdf(array_merge([$keyword], array_values($titles)));
        $maxSim = 0.0;
        foreach ($titles as $title) {
            $sim = $this->nlp->cosineSimilarity($keyword, $title, $corpus);
            if ($sim > $maxSim) {
                $maxSim = $sim;
            }
        }

        return max(0.0, 1.0 - $maxSim);
    }
}
