<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;

/**
 * Cross-Platform Statistical Profiler (Phase 7).
 * Computes strict within-bucket (platform x format) Log-Median & MAD baselines (Z_bucket).
 * Invariant: NEVER averages raw views/impressions across incompatible platform buckets
 * (e.g. TikTok 3s views are NEVER averaged directly with YouTube Long views).
 */
class CrossPlatformProfilerService
{
    public const METRIC_SEMANTICS = [
        'youtube'   => 'yt_views',
        'instagram' => 'ig_views_and_reach',
        'facebook'  => 'fb_post_media_view',
        'tiktok'    => 'tiktok_video_views',
    ];

    public function __construct(
        protected MetricNormalizationService $normalizer,
        protected ArabicTopicNlpService $nlp
    ) {
    }

    /**
     * Build within-bucket normalized performance summary and exploratory topic transfer signals.
     *
     * @return array{
     *     buckets: array<int, array<string, mixed>>,
     *     exploratory_topic_transfers: array<int, array<string, mixed>>,
     *     cross_platform_raw_average: null
     * }
     */
    public function buildProfile(int $userId): array
    {
        $items = ContentItem::where('user_id', $userId)
            ->where('ownership_scope', 'owned')
            ->whereNotNull('latest_views')
            ->orderBy('published_at', 'desc')
            ->limit(250)
            ->get();

        $grouped = [];
        foreach ($items as $item) {
            if ($item->format === 'unknown') {
                continue;
            }
            $bucketKey = "{$item->platform}:{$item->format}";
            $grouped[$bucketKey]['platform'] = $item->platform;
            $grouped[$bucketKey]['format'] = $item->format;
            $grouped[$bucketKey]['items'][] = $item;
        }

        $buckets = [];
        $topicBuckets = [];

        foreach ($grouped as $bucketKey => $group) {
            $bucketItems = $group['items'];
            $viewsList = array_map(fn (ContentItem $i) => (float) $i->latest_views, $bucketItems);
            $medianViews = $this->normalizer->median($viewsList);

            $zScores = [];
            foreach ($bucketItems as $idx => $item) {
                $refs = $viewsList;
                array_splice($refs, $idx, 1);
                $norm = $this->normalizer->scoreAgainstReference((float) $item->latest_views, $refs);
                $zScores[] = $norm['z_log'];

                $tokens = $this->nlp->extractContentTokens((string) $item->title_or_caption);
                foreach ($tokens['unigrams'] as $tok) {
                    $topicBuckets[$tok][$bucketKey][] = $norm['z_log'];
                }
            }

            $buckets[] = [
                'bucket'           => $bucketKey,
                'platform'         => $group['platform'],
                'format'           => $group['format'],
                'metric_semantics' => self::METRIC_SEMANTICS[$group['platform']] ?? 'platform_views',
                'sample_size'      => count($bucketItems),
                'median_views'     => round($medianViews, 1),
                'top_z_bucket'     => !empty($zScores) ? round(max($zScores), 3) : 0.0,
                'confidence'       => count($bucketItems) >= 15 ? 'high' : (count($bucketItems) >= 5 ? 'medium' : 'low'),
            ];
        }

        // Exploratory topic transfer signals: topics performing well (median Z_bucket >= 0.5) across >= 2 platforms
        $transfers = [];
        foreach ($topicBuckets as $topic => $perBucket) {
            $platformsHit = [];
            $bucketMedians = [];
            foreach ($perBucket as $bKey => $zVals) {
                $plat = explode(':', $bKey)[0];
                $medZ = $this->normalizer->median($zVals);
                if ($medZ >= 0.3) {
                    $platformsHit[$plat] = true;
                }
                $bucketMedians[$bKey] = round($medZ, 3);
            }
            if (count($platformsHit) >= 2) {
                $transfers[] = [
                    'topic'          => $topic,
                    'platforms'      => array_keys($platformsHit),
                    'bucket_z_scores' => $bucketMedians,
                    'note'           => 'إشارة استكشافية: الموضوع متفوق داخل أكثر من منصة (بدون افتراض سببية مباشرة).',
                ];
            }
        }

        return [
            'buckets'                     => $buckets,
            'exploratory_topic_transfers' => array_slice($transfers, 0, 5),
            // Explicitly null: raw cross-platform view averages are mathematically invalid across platforms
            'cross_platform_raw_average'  => null,
        ];
    }
}
