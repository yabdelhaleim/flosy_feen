<?php

namespace App\Services\Intelligence\Adapters\Concerns;

use App\Models\PlatformConnection;
use App\Services\Intelligence\ContentSnapshotRecorder;
use App\Services\Intelligence\DTOs\NormalizedContentDTO;
use Carbon\CarbonImmutable;

trait SyncsPaginatedCatalog
{
    /**
     * Paginate through up to $maxPages of a platform connector using catalog_next_page_token
     * and persist each item with verified owner provenance.
     */
    protected function syncPaginatedPages(
        PlatformConnection $connection,
        ContentSnapshotRecorder $recorder,
        string $discoverySource,
        int $maxPages = 2,
        ?\Closure $metricsMapper = null
    ): int {
        $maxPages = max(1, min(10, $maxPages));
        $cursor = $connection->catalog_next_page_token;
        $now = CarbonImmutable::now('UTC');
        $count = 0;
        $hasMore = false;
        $coverage = $connection->catalog_coverage ?: 'none';

        for ($p = 0; $p < $maxPages; $p++) {
            $page = $this->fetchContentPage($connection, $cursor);
            $coverage = (string) ($page['coverage'] ?? $coverage);

            foreach ($page['items'] as $dto) {
                /** @var NormalizedContentDTO $dto */
                $metrics = $dto->toRecorderMetricsData();
                if ($metricsMapper !== null) {
                    $metrics = $metricsMapper($dto, $metrics);
                }

                $recorder->recordObservation(
                    $connection->user_id,
                    $dto->toRecorderItemData('owned', $discoverySource),
                    $metrics,
                    $now,
                    $connection,
                    recordPeriodic: true,
                    verifiedOwnerConnection: true
                );
                $count++;
            }

            $cursor = $page['next_page_token'] ?? null;
            $hasMore = (bool) ($page['has_more'] ?? false);
            if (!$hasMore || !$cursor) {
                $cursor = null;
                break;
            }
        }

        $connection->update([
            'catalog_next_page_token' => $hasMore ? $cursor : null,
            'catalog_coverage'        => $hasMore ? 'partial_chunked' : $coverage,
            'catalog_backfilled_at'   => !$hasMore ? $now : $connection->catalog_backfilled_at,
            'last_synced_at'          => $now,
            'last_sync_error'         => null,
        ]);

        return $count;
    }
}
