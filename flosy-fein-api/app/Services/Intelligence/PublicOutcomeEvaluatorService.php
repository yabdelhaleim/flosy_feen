<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentRecommendation;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Evaluates confirmed published recommendations at >=7d horizon against the creator's
 * 7d milestone/mature baseline using Log-Median & MAD Z_log (Phase 5).
 */
class PublicOutcomeEvaluatorService
{
    public function __construct(protected MetricNormalizationService $normalizer)
    {
    }

    /**
     * Evaluate all pending confirmed-published recommendations (for one user or all users).
     * Never evaluates rejected or unlinked recommendations.
     *
     * @return array{evaluated: int, skipped_insufficient_age_or_views: int}
     */
    public function evaluatePendingOutcomes(?int $userId = null, ?CarbonInterface $nowUtc = null): array
    {
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');
        $cutoff7d = $now->copy()->subDays(7);

        $query = ContentRecommendation::with('linkedContentItem')
            ->where('status', 'published')
            ->whereNotNull('linked_content_item_id')
            ->whereNull('actual_z_log_7d');

        if ($userId !== null) {
            $query->where('user_id', $userId);
        }

        $recs = $query->orderBy('id', 'asc')->limit(100)->get();
        $evaluated = 0;
        $skipped = 0;

        foreach ($recs as $rec) {
            $item = $rec->linkedContentItem;
            if ($item === null || (int) $item->user_id !== (int) $rec->user_id) {
                $skipped++;
                continue;
            }

            // Prefer 7d milestone snapshot; fall back to latest_views only if item is >= 7d old
            $snap7d = ContentMetricSnapshot::where('content_item_id', $item->id)
                ->where('snapshot_type', 'milestone')
                ->where('milestone_label', '7d')
                ->whereNotNull('views')
                ->orderBy('target_offset_sec', 'asc')
                ->first();

            $targetViews = null;
            if ($snap7d !== null) {
                $targetViews = (float) $snap7d->views;
            } elseif ($item->published_at !== null && $item->published_at->lte($cutoff7d) && $item->latest_views !== null) {
                $targetViews = (float) $item->latest_views;
            }

            if ($targetViews === null) {
                $skipped++;
                continue;
            }

            $refs = $this->loadReference7dViews($item);
            $norm = $this->normalizer->scoreAgainstReference($targetViews, $refs);

            $rec->actual_z_log_7d = $norm['z_log'];
            $rec->outcome_evaluated_at = $now;
            $rec->save();
            $evaluated++;
        }

        return [
            'evaluated'                         => $evaluated,
            'skipped_insufficient_age_or_views' => $skipped,
        ];
    }

    /**
     * @return float[]
     */
    private function loadReference7dViews(ContentItem $item): array
    {
        $snapRefs = ContentMetricSnapshot::query()
            ->join('content_items', 'content_items.id', '=', 'content_metric_snapshots.content_item_id')
            ->where('content_items.user_id', $item->user_id)
            ->where('content_items.platform', $item->platform)
            ->where('content_items.ownership_scope', 'owned')
            ->where('content_items.id', '!=', $item->id)
            ->where('content_metric_snapshots.snapshot_type', 'milestone')
            ->where('content_metric_snapshots.milestone_label', '7d')
            ->whereNotNull('content_metric_snapshots.views')
            ->when($item->format !== 'unknown', fn ($q) => $q->where('content_items.format', $item->format))
            ->pluck('content_metric_snapshots.views')
            ->map(fn ($v) => (float) $v)
            ->all();

        if (count($snapRefs) >= 3) {
            return $snapRefs;
        }

        return ContentItem::where('user_id', $item->user_id)
            ->where('platform', $item->platform)
            ->where('ownership_scope', 'owned')
            ->where('id', '!=', $item->id)
            ->whereNotNull('latest_views')
            ->when($item->format !== 'unknown', fn ($q) => $q->where('format', $item->format))
            ->limit(60)
            ->pluck('latest_views')
            ->map(fn ($v) => (float) $v)
            ->all();
    }
}
