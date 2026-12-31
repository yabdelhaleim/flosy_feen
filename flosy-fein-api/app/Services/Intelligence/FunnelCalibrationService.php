<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\CreatorIntelligenceProfile;
use Carbon\Carbon;

/**
 * OAuth Funnel Attribution & Calibration Service (Phase 9).
 * Decomposes Impressions -> CTR (packaging: Title/Thumbnail) -> AVD (content retention/script).
 * Invariant: Low CTR with healthy Impressions penalizes Title/Hook weight WITHOUT degrading Topic weight.
 */
class FunnelCalibrationService
{
    public const HEALTHY_CTR_THRESHOLD = 4.0; // %

    /**
     * @return array{
     *     eligible: bool,
     *     sample_size: int,
     *     avg_impressions: ?float,
     *     avg_ctr: ?float,
     *     avg_watch_sec: ?float,
     *     title_hook_weight: float,
     *     topic_weight: float,
     *     retention_weight: float,
     *     bottleneck: ?string,
     *     diagnosis: string
     * }
     */
    public function calibrateForUser(int $userId, string $platform = 'youtube'): array
    {
        $items = ContentItem::where('user_id', $userId)
            ->where('platform', $platform)
            ->where('ownership_scope', 'owned')
            ->get(['id', 'duration_sec', 'format']);

        if ($items->isEmpty()) {
            return $this->emptyResult('لا توجد بيانات OAuth كافية لتحليل القمع (Impressions / CTR / AVD).');
        }

        $itemIds = $items->pluck('id')->all();

        $reachSnaps = ContentMetricSnapshot::whereIn('content_item_id', $itemIds)
            ->where('source_mode', 'youtube_reporting_a1')
            ->whereNotNull('impressions')
            ->get();

        $analyticsSnaps = ContentMetricSnapshot::whereIn('content_item_id', $itemIds)
            ->where('source_mode', 'youtube_analytics_v2')
            ->whereNotNull('avg_watch_sec')
            ->get();

        if ($reachSnaps->isEmpty() && $analyticsSnaps->isEmpty()) {
            return $this->emptyResult('اربط تحليلات YouTube OAuth أولاً لتفعيل تشخيص Impressions مقابل CTR وAVD.');
        }

        $avgImpressions = $reachSnaps->isNotEmpty() ? round((float) $reachSnaps->avg('impressions'), 1) : null;
        $avgCtr = $reachSnaps->whereNotNull('ctr')->isNotEmpty() ? round((float) $reachSnaps->whereNotNull('ctr')->avg('ctr'), 2) : null;
        $avgWatchSec = $analyticsSnaps->isNotEmpty() ? round((float) $analyticsSnaps->avg('avg_watch_sec'), 1) : null;

        // Credit attribution: separate packaging (Title/Hook) from Topic & Script Retention
        $titleHookWeight = 1.0;
        $topicWeight = 1.0;
        $retentionWeight = 1.0;
        $bottleneck = 'balanced';
        $diagnosis = 'قمع المشاهدة متوازن بين الوصول (Impressions) والنقر (CTR) والاحتفاظ (AVD).';

        if ($avgImpressions !== null && $avgImpressions >= 5000 && $avgCtr !== null && $avgCtr < self::HEALTHY_CTR_THRESHOLD) {
            // Topic generated Impressions, packaging failed -> penalize Title/Hook ONLY, keep Topic >= 1.0
            $titleHookWeight = round(max(0.55, $avgCtr / self::HEALTHY_CTR_THRESHOLD), 3);
            $topicWeight = 1.15;
            $bottleneck = 'packaging_title_hook';
            $diagnosis = sprintf(
                'الموضوع يجذب ظهوراً جيداً (%s Impressions)، لكن CTR منخفض (%.2f%%) — المشكلة في العنوان/الصورة المصغرة وليس في الموضوع.',
                number_format($avgImpressions),
                $avgCtr
            );
        } elseif ($avgCtr !== null && $avgCtr >= self::HEALTHY_CTR_THRESHOLD && $avgWatchSec !== null && $avgWatchSec < 45.0) {
            // Packaging worked, early retention/pacing dropped -> penalize retention weight
            $retentionWeight = 0.75;
            $bottleneck = 'content_retention';
            $diagnosis = sprintf(
                'العنوان والصورة المصغرة ناجحان (CTR %.2f%%)، لكن متوسط المشاهدة (%.1f ث) يحتاج تحسين الإيقاع والهوك الأولي.',
                $avgCtr,
                $avgWatchSec
            );
        }

        $sampleSize = max($reachSnaps->count(), $analyticsSnaps->count());

        CreatorIntelligenceProfile::updateOrCreate(
            ['user_id' => $userId, 'platform' => $platform, 'format' => 'all'],
            [
                'calibrated_weights_json' => [
                    'title_hook_weight' => $titleHookWeight,
                    'topic_weight'      => $topicWeight,
                    'retention_weight'  => $retentionWeight,
                    'bottleneck'        => $bottleneck,
                ],
                'evidence_counts_json' => [
                    'reach_snapshots'     => $reachSnaps->count(),
                    'analytics_snapshots' => $analyticsSnaps->count(),
                ],
                'last_calibrated_at' => Carbon::now('UTC'),
            ]
        );

        return [
            'eligible'          => true,
            'sample_size'       => $sampleSize,
            'avg_impressions'   => $avgImpressions,
            'avg_ctr'           => $avgCtr,
            'avg_watch_sec'     => $avgWatchSec,
            'title_hook_weight' => $titleHookWeight,
            'topic_weight'      => $topicWeight,
            'retention_weight'  => $retentionWeight,
            'bottleneck'        => $bottleneck,
            'diagnosis'         => $diagnosis,
        ];
    }

    private function emptyResult(string $msg): array
    {
        return [
            'eligible'          => false,
            'sample_size'       => 0,
            'avg_impressions'   => null,
            'avg_ctr'           => null,
            'avg_watch_sec'     => null,
            'title_hook_weight' => 1.0,
            'topic_weight'      => 1.0,
            'retention_weight'  => 1.0,
            'bottleneck'        => null,
            'diagnosis'         => $msg,
        ];
    }
}
