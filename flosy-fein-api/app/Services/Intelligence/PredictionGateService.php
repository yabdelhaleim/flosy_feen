<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentRecommendation;

/**
 * Independent Evidence Gates (Phase 9).
 * Prevents any predictor from emitting forecasts without verified minimum sample size
 * and active feature flag. Returns explicit progress bars for missing evidence.
 */
class PredictionGateService
{
    /**
     * Evaluate all four independent evidence gates for a user.
     *
     * @return array<string, array{
     *     status: 'eligible'|'insufficient_evidence',
     *     current: int,
     *     required: int,
     *     progress_pct: int,
     *     progress_label: string
     * }>
     */
    public function evaluateAllGates(int $userId, string $platform = 'youtube'): array
    {
        $enabled = (bool) config('intelligence.predictors_enabled');

        $reqBestTime = (int) config('intelligence.predictors.best_time_min_24h_snapshots', 30);
        $reqTopic = (int) config('intelligence.predictors.topic_min_items', 15);
        $reqFormat = (int) config('intelligence.predictors.format_min_per_bucket', 8);
        $reqOutcome = (int) config('intelligence.predictors.outcome_min_evaluated', 25);

        $count24h = ContentMetricSnapshot::query()
            ->join('content_items', 'content_items.id', '=', 'content_metric_snapshots.content_item_id')
            ->where('content_items.user_id', $userId)
            ->where('content_items.platform', $platform)
            ->where('content_items.ownership_scope', 'owned')
            ->where('content_metric_snapshots.snapshot_type', 'milestone')
            ->where('content_metric_snapshots.milestone_label', '24h')
            ->whereNotNull('content_items.published_at')
            ->whereNotNull('content_metric_snapshots.views')
            ->distinct('content_items.id')
            ->count('content_items.id');

        $countTopic = ContentItem::where('user_id', $userId)
            ->where('platform', $platform)
            ->where('ownership_scope', 'owned')
            ->whereNotNull('latest_views')
            ->count();

        if ($platform === 'youtube') {
            $longCount = ContentItem::where('user_id', $userId)
                ->where('platform', $platform)
                ->where('ownership_scope', 'owned')
                ->where('format', 'long')
                ->whereNotNull('latest_views')
                ->count();
            $shortCount = ContentItem::where('user_id', $userId)
                ->where('platform', $platform)
                ->where('ownership_scope', 'owned')
                ->where('format', 'short')
                ->whereNotNull('latest_views')
                ->count();
            $formatMinBucket = min($longCount, $shortCount);
            $formatLabel = "متاح {$longCount} طويل و{$shortCount} قصير (المطلوب {$reqFormat} لكل صيغة)";
        } else {
            $fmtCounts = ContentItem::where('user_id', $userId)
                ->where('platform', $platform)
                ->where('ownership_scope', 'owned')
                ->whereNotIn('format', ['unknown'])
                ->whereNotNull('latest_views')
                ->selectRaw('format, COUNT(*) as cnt')
                ->groupBy('format')
                ->orderByDesc('cnt')
                ->pluck('cnt', 'format')
                ->all();
            $topCounts = array_values($fmtCounts);
            $firstCnt = (int) ($topCounts[0] ?? 0);
            $secondCnt = (int) ($topCounts[1] ?? 0);
            $formatMinBucket = min($firstCnt, $secondCnt);
            $formatLabel = "متاح {$firstCnt} و{$secondCnt} لأكثر صيغتين نشراً (المطلوب {$reqFormat} لكل صيغة)";
        }

        $countOutcome = ContentRecommendation::where('user_id', $userId)
            ->where('status', 'published')
            ->whereNotNull('actual_z_log_7d')
            ->count();

        return [
            'best_time' => $this->formatGate($enabled, $count24h, $reqBestTime, "متاح {$count24h}/{$reqBestTime} فيديو ببيانات 24 ساعة وتوقيت موثق"),
            'topic'     => $this->formatGate($enabled, $countTopic, $reqTopic, "متاح {$countTopic}/{$reqTopic} فيديو منشور لتحليل أداء المواضيع"),
            'format'    => $this->formatGate($enabled, $formatMinBucket, $reqFormat, $formatLabel),
            'outcome'   => $this->formatGate($enabled, $countOutcome, $reqOutcome, "متاح {$countOutcome}/{$reqOutcome} توصية منشورة ومقيّمة بعد 7 أيام"),
        ];
    }

    private function formatGate(bool $enabled, int $current, int $required, string $label): array
    {
        $eligible = $enabled && $current >= $required;

        return [
            'status'         => $eligible ? 'eligible' : 'insufficient_evidence',
            'current'        => $current,
            'required'       => $required,
            'progress_pct'   => (int) min(100, round(($current / max(1, $required)) * 100)),
            'progress_label' => $label,
        ];
    }
}
