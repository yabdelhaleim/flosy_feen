<?php

namespace App\Services\Intelligence;

use App\Models\ContentMetricSnapshot;
use App\Models\ContentMetricSnapshotArchive;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * Non-Destructive Scale Archival Service (Phase 10).
 * Moves ONLY periodic snapshots older than configured retention window (default 90d)
 * into content_metric_snapshots_archive. Milestone snapshots (24h..365d) are NEVER archived or deleted.
 */
class PeriodicSnapshotArchiver
{
    /**
     * @return array{archived: int, remaining_milestones: int}
     */
    public function archiveOldPeriodicSnapshots(?int $olderThanDays = null, ?CarbonInterface $nowUtc = null): array
    {
        $days = max(30, $olderThanDays ?? (int) config('intelligence.archival.periodic_archive_after_days', 90));
        $batchSize = max(50, min(2000, (int) config('intelligence.archival.batch_size', 500)));
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');
        $cutoff = $now->copy()->subDays($days);

        $archivedTotal = 0;

        while (true) {
            $batch = ContentMetricSnapshot::where('snapshot_type', 'periodic')
                ->where('captured_at', '<', $cutoff)
                ->orderBy('id', 'asc')
                ->limit($batchSize)
                ->get();

            if ($batch->isEmpty()) {
                break;
            }

            DB::transaction(function () use ($batch, $now, &$archivedTotal) {
                $idsToDelete = [];
                foreach ($batch as $snap) {
                    ContentMetricSnapshotArchive::firstOrCreate(
                        ['original_snapshot_id' => $snap->id],
                        [
                            'content_item_id'       => $snap->content_item_id,
                            'snapshot_type'         => $snap->snapshot_type,
                            'source_mode'           => $snap->source_mode,
                            'metric_schema_version' => $snap->metric_schema_version,
                            'idempotency_key'       => $snap->idempotency_key,
                            'seconds_since_publish' => $snap->seconds_since_publish,
                            'captured_at'           => $snap->captured_at,
                            'views'                 => $snap->views,
                            'unique_reach'          => $snap->unique_reach,
                            'impressions'           => $snap->impressions,
                            'likes'                 => $snap->likes,
                            'comments'              => $snap->comments,
                            'shares'                => $snap->shares,
                            'saves'                 => $snap->saves,
                            'ctr'                   => $snap->ctr,
                            'avg_watch_sec'         => $snap->avg_watch_sec,
                            'platform_extras_json'  => $snap->platform_extras_json,
                            'archived_at'           => $now,
                        ]
                    );
                    $idsToDelete[] = $snap->id;
                }

                // Strictly scoped to snapshot_type = 'periodic' as a secondary safety guard
                $deleted = ContentMetricSnapshot::whereIn('id', $idsToDelete)
                    ->where('snapshot_type', 'periodic')
                    ->delete();

                $archivedTotal += $deleted;
            });

            if ($batch->count() < $batchSize) {
                break;
            }
        }

        $milestonesCount = ContentMetricSnapshot::where('snapshot_type', 'milestone')->count();

        return [
            'archived'             => $archivedTotal,
            'remaining_milestones' => $milestonesCount,
        ];
    }
}
