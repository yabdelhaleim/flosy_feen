<?php

namespace App\Services\Intelligence;

use App\Jobs\ScanDueMilestonesJob;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Services\Intelligence\Adapters\YouTubePublicAdapter;
use App\Services\Intelligence\Contracts\PlatformAdapterInterface;
use App\Services\Intelligence\DTOs\NormalizedContentDTO;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Cache\DatabaseLock;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use InvalidArgumentException;
use RuntimeException;

/**
 * Orchestrates multi-platform catalog discovery, bounded periodic sync,
 * atomic milestone state transitions, lock renewal, and lease-token fencing.
 */
class ContentSyncService
{
    public const MILESTONE_STATES = [
        'pending',
        'due',
        'in_flight',
        'captured',
        'retrying',
        'failed_permanent',
        'expired_missed',
    ];

    public const TERMINAL_STATES = ['captured', 'failed_permanent', 'expired_missed'];

    public function __construct(
        protected YouTubePublicAdapter $youtubeAdapter,
        protected YouTubeQuotaGuard $quotaGuard,
        protected ContentSnapshotRecorder $recorder
    ) {
    }

    public function resolveAdapter(PlatformConnection $connection): PlatformAdapterInterface
    {
        return match ($connection->platform) {
            'youtube' => $this->youtubeAdapter,
            default   => throw new InvalidArgumentException("Unsupported sync platform: {$connection->platform}"),
        };
    }

    /**
     * Controlled manual synchronization enforcing strict ownership, active status, cooldown, and quota.
     *
     * @return array<string, mixed>
     */
    public function syncConnectionManual(int $userId, int $connectionId, ?CarbonInterface $nowUtc = null): array
    {
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');

        $connection = PlatformConnection::where('id', $connectionId)
            ->where('user_id', $userId)
            ->firstOrFail();

        if (!config('intelligence.channel_sync_enabled')) {
            throw new RuntimeException('Intelligence channel synchronization is currently disabled.', 503);
        }

        $this->quotaGuard->assertSafeRuntimeConfiguration();

        if ($connection->status !== 'active') {
            throw new RuntimeException("Connection #{$connection->id} is not active (status: {$connection->status}).", 422);
        }

        $cooldownSeconds = (int) config('intelligence.youtube.manual_sync_cooldown_seconds', 300);
        $cooldownKey = "yt_manual_cooldown:{$connection->id}";
        $blockedUntil = Cache::get($cooldownKey);
        if (is_string($blockedUntil) && Carbon::parse($blockedUntil)->utc()->gt($now)) {
            throw new RuntimeException('Manual sync cooldown is still active for this connection.', 429);
        }

        $scope = $this->quotaGuard->resolveCredentialScope($connection);
        if ($scope['source_type'] !== 'rss_only' && !$this->quotaGuard->canSpend($scope, 1, $connection, $now)) {
            throw new RuntimeException('Credential quota cooldown or daily budget exhausted.', 429);
        }

        Cache::put($cooldownKey, $now->copy()->addSeconds($cooldownSeconds)->toIso8601String(), $cooldownSeconds);

        return $this->syncConnection($connection, 'daily', $now);
    }

    /**
     * Run bounded catalog discovery or periodic metric synchronization for one active connection.
     *
     * @return array<string, mixed>
     */
    public function syncConnection(
        PlatformConnection $connection,
        string $mode = 'daily',
        ?CarbonInterface $nowUtc = null,
        string $ownershipScope = 'owned'
    ): array {
        if (!config('intelligence.channel_sync_enabled')) {
            return ['status' => 'disabled', 'items_synced' => 0, 'quota_units' => 0];
        }

        $this->quotaGuard->assertSafeRuntimeConfiguration();
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');

        if ($connection->status !== 'active') {
            return ['status' => 'skipped_inactive', 'items_synced' => 0, 'quota_units' => 0];
        }

        $leaseSeconds = (int) config('intelligence.youtube.lock_lease_seconds', 300);
        $lock = Cache::lock("sync_conn:{$connection->id}:{$mode}", $leaseSeconds);
        if (!$lock->get()) {
            return ['status' => 'locked', 'items_synced' => 0, 'quota_units' => 0];
        }

        try {
            $adapter = $this->resolveAdapter($connection);
            $scope = $this->quotaGuard->resolveCredentialScope($connection);

            if ($scope['source_type'] !== 'rss_only' && !$this->quotaGuard->canSpend($scope, 1, $connection, $now)) {
                return ['status' => 'quota_blocked', 'items_synced' => 0, 'quota_units' => 0];
            }

            if ($mode === 'early_72h') {
                return $this->runEarlyWindowPeriodicSync($connection, $adapter, $scope, $now, $lock, $leaseSeconds, $ownershipScope);
            }

            if ($connection->catalog_backfilled_at === null && $scope['source_type'] !== 'rss_only') {
                return $this->runBoundedOnboardingDiscovery($connection, $adapter, $scope, $now, $lock, $leaseSeconds, $ownershipScope);
            }

            return $this->runDailyDiscoveryAndActivePeriodicSync($connection, $adapter, $scope, $now, $lock, $leaseSeconds, $ownershipScope);
        } finally {
            optional($lock)->release();
        }
    }

    /**
     * Scan due milestone windows across active connections, grouped strictly by credential_scope_key.
     *
     * @return array<string, mixed>
     */
    public function scanAndDispatchDueMilestones(?CarbonInterface $nowUtc = null, bool $dispatchAsync = true): array
    {
        if (!config('intelligence.channel_sync_enabled')) {
            return ['status' => 'disabled', 'expired_marked' => 0, 'batches_dispatched' => 0, 'claims_count' => 0];
        }

        $this->quotaGuard->assertSafeRuntimeConfiguration();
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');

        $expiredMarked = $this->expireOverdueMilestones($now);

        $connections = PlatformConnection::with('user')
            ->where('platform', 'youtube')
            ->where('status', 'active')
            ->get()
            ->keyBy('id');

        if ($connections->isEmpty()) {
            return ['expired_marked' => $expiredMarked, 'batches_dispatched' => 0, 'claims_count' => 0];
        }

        $items = ContentItem::where('platform', 'youtube')
            ->whereNotNull('platform_connection_id')
            ->whereIn('platform_connection_id', $connections->keys()->all())
            ->whereNotNull('published_at')
            ->orderBy('id', 'asc')
            ->get();

        $groupedByPrincipal = [];
        foreach ($items as $item) {
            $conn = $connections->get($item->platform_connection_id);
            if ($conn === null || (int) $conn->user_id !== (int) $item->user_id) {
                continue;
            }

            $scope = $this->quotaGuard->resolveCredentialScope($conn);
            if ($scope['source_type'] === 'rss_only') {
                continue; // RSS feeds cannot use batched videos.list endpoints
            }

            if (!$this->quotaGuard->canSpend($scope, 1, $conn, $now)) {
                continue;
            }

            $dueLabels = $this->findEligibleScannerLabels($item, 'youtube_data_v3', $now);
            if (empty($dueLabels)) {
                continue;
            }

            $principal = $scope['principal'];
            if (!isset($groupedByPrincipal[$principal])) {
                $groupedByPrincipal[$principal] = [
                    'anchor_connection_id' => $conn->id,
                    'items'                => [],
                ];
            }
            $groupedByPrincipal[$principal]['items'][] = [
                'item_id'     => $item->id,
                'external_id' => $item->external_id,
                'labels'      => $dueLabels,
            ];
        }

        $batchSize = max(1, min(50, (int) config('intelligence.youtube.milestone_batch_size', 50)));
        $leaseSeconds = (int) config('intelligence.youtube.lock_lease_seconds', 300);
        $batchesDispatched = 0;
        $totalClaims = 0;

        foreach ($groupedByPrincipal as $principal => $group) {
            foreach (array_chunk($group['items'], $batchSize) as $chunk) {
                $claimed = $this->claimMilestoneBatch($chunk, 'youtube_data_v3', $now, $leaseSeconds);
                if (empty($claimed)) {
                    continue;
                }

                $batchesDispatched++;
                $totalClaims += count($claimed);

                if ($dispatchAsync) {
                    ScanDueMilestonesJob::dispatch($principal, (int) $group['anchor_connection_id'], $claimed);
                } else {
                    $this->executeClaimedMilestoneBatch($principal, (int) $group['anchor_connection_id'], $claimed, $now);
                }
            }
        }

        return [
            'expired_marked'     => $expiredMarked,
            'batches_dispatched' => $batchesDispatched,
            'claims_count'       => $totalClaims,
        ];
    }

    /**
     * Safely revert any still-fenced in-flight claims back to 'due' when channel_sync_enabled is disabled.
     *
     * @param  array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>  $claims
     */
    public function releaseDisabledClaims(array $claims, string $sourceMode = 'youtube_data_v3'): void
    {
        if (!empty($claims)) {
            $this->releaseClaimsBackToDue($claims, $sourceMode);
        }
    }

    /**
     * Execute a claimed batch of up to 50 video IDs under a single credential principal with fencing & lock lease renewal.
     *
     * @param  array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>  $claims
     * @return array<string, mixed>
     */
    public function executeClaimedMilestoneBatch(
        string $principal,
        int $anchorConnectionId,
        array $claims,
        ?CarbonInterface $nowUtc = null
    ): array {
        if (!config('intelligence.channel_sync_enabled')) {
            $this->releaseClaimsBackToDue($claims, 'youtube_data_v3');

            return ['status' => 'disabled', 'captured' => 0];
        }

        $this->quotaGuard->assertSafeRuntimeConfiguration();
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');

        if (empty($claims)) {
            return ['status' => 'empty', 'captured' => 0];
        }

        $anchorConn = PlatformConnection::with('user')->find($anchorConnectionId);
        if ($anchorConn === null || $anchorConn->status !== 'active') {
            $this->releaseClaimsBackToDue($claims, 'youtube_data_v3');

            return ['status' => 'inactive_connection', 'captured' => 0];
        }

        $scope = $this->quotaGuard->resolveCredentialScope($anchorConn);
        if ($scope['principal'] !== $principal || $scope['api_key'] === null) {
            $this->releaseClaimsBackToDue($claims, 'youtube_data_v3');

            return ['status' => 'principal_mismatch', 'captured' => 0];
        }

        if (!$this->quotaGuard->canSpend($scope, 1, $anchorConn, $now)) {
            $this->releaseClaimsBackToDue($claims, 'youtube_data_v3');

            return ['status' => 'quota_blocked', 'captured' => 0];
        }

        // Sort claims deterministically by item_id ascending to prevent lock-order deadlocks.
        usort($claims, fn ($a, $b) => $a['item_id'] <=> $b['item_id']);

        $leaseSeconds = (int) config('intelligence.youtube.lock_lease_seconds', 300);
        $lockKey = 'ms_batch:' . $principal . ':' . md5(json_encode(array_column($claims, 'lease_token')));
        $lock = Cache::lock($lockKey, $leaseSeconds);
        if (!$lock->get()) {
            return ['status' => 'locked', 'captured' => 0];
        }

        try {
            // Preflight: verify at least one claimed item still holds a valid matching lease_token.
            $validClaims = $this->filterValidFencedClaims($claims, 'youtube_data_v3');
            if (empty($validClaims)) {
                return ['status' => 'stale_claims_rejected', 'captured' => 0];
            }

            if (!$this->renewLeaseLock($lock, $leaseSeconds)) {
                throw new RuntimeException('Lock lease refresh failed prior to YouTube API request.');
            }

            $externalIds = array_values(array_unique(array_column($validClaims, 'external_id')));

            try {
                $batchResult = $this->youtubeAdapter->fetchContentMetrics($anchorConn, array_slice($externalIds, 0, 50));
            } catch (RuntimeException $e) {
                $code = $e->getCode();
                if ($code === 403 && str_contains($e->getMessage(), 'quotaExceeded')) {
                    $this->releaseClaimsBackToDue($validClaims, 'youtube_data_v3');

                    return ['status' => 'quota_exceeded', 'captured' => 0];
                }

                $this->handleTransientBatchFailure($validClaims, 'youtube_data_v3', $principal, $anchorConnectionId, $now, $e->getMessage());

                return ['status' => 'retrying_or_failed', 'captured' => 0];
            }

            $capturedCount = 0;
            $expiredCount = 0;
            $staleRejected = 0;
            $failedItems = 0;

            foreach ($validClaims as $claim) {
                try {
                    DB::transaction(function () use (
                        $claim,
                        $batchResult,
                        $now,
                        &$capturedCount,
                        &$expiredCount,
                        &$staleRejected
                    ) {
                        $item = ContentItem::where('id', $claim['item_id'])
                            ->lockForUpdate()
                            ->first();

                        if ($item === null) {
                            return;
                        }

                        $verifiedLabels = $this->extractStillFencedLabels(
                            $item,
                            'youtube_data_v3',
                            $claim['labels'],
                            $claim['lease_token']
                        );
                        if (empty($verifiedLabels)) {
                            $staleRejected++;

                            return;
                        }

                        if (in_array($item->external_id, $batchResult['missing_ids'], true)) {
                            $this->applyMilestoneStates($item, 'youtube_data_v3', $verifiedLabels, [
                                'state'           => 'failed_permanent',
                                'reason'          => 'video_unavailable_404',
                                'lease_token'     => null,
                                'in_flight_until' => null,
                                'updated_at'      => $now->toIso8601String(),
                            ]);

                            return;
                        }

                        $dto = $batchResult['items'][$item->external_id] ?? null;
                        if (!$dto instanceof NormalizedContentDTO) {
                            return;
                        }

                        $itemConn = $item->platform_connection_id
                            ? PlatformConnection::with('user')->find($item->platform_connection_id)
                            : null;

                        if ($itemConn !== null && (int) $itemConn->user_id !== (int) $item->user_id) {
                            throw new InvalidArgumentException('ContentItem connection ownership mismatch.');
                        }

                        $itemData = $dto->toRecorderItemData($item->ownership_scope);
                        if (($itemData['external_account_id'] ?? null) === null && $item->external_account_id !== null) {
                            $itemData['external_account_id'] = $item->external_account_id;
                        }

                        $this->recorder->recordObservation(
                            $item->user_id,
                            $itemData,
                            $dto->toRecorderMetricsData(),
                            $now,
                            $itemConn,
                            recordPeriodic: false,
                            verifiedOwnerConnection: false
                        );

                        // Reload post-recorder item and verify actual persisted snapshots + windows before marking 'captured'.
                        $freshItem = ContentItem::where('id', $item->id)->lockForUpdate()->firstOrFail();
                        if ($dto->isLiveStream && !$freshItem->is_live_stream) {
                            $freshItem->is_live_stream = true;
                        }

                        $elapsedSec = $freshItem->published_at !== null
                            ? max(0, $now->getTimestamp() - $freshItem->published_at->getTimestamp())
                            : null;
                        $persistedSnapshotLabels = $this->recorder->getCapturedMilestoneLabels($freshItem, 'youtube_data_v3');

                        $toCapture = [];
                        $toExpire = [];
                        $toRelease = [];

                        foreach ($verifiedLabels as $label) {
                            [$targetSec, $minSec, $maxSec] = ContentSnapshotRecorder::MILESTONES[$label];
                            $snapshotExists = in_array($label, $persistedSnapshotLabels, true);
                            $inWindow = $elapsedSec !== null && $elapsedSec >= $minSec && $elapsedSec <= $maxSec;

                            if ($snapshotExists && ($inWindow || $elapsedSec === null || $elapsedSec > $maxSec)) {
                                $toCapture[] = $label;
                            } elseif ($elapsedSec !== null && $elapsedSec > $maxSec) {
                                $toExpire[] = $label;
                            } else {
                                $toRelease[] = $label;
                            }
                        }

                        if (!empty($toCapture)) {
                            $this->applyMilestoneStates($freshItem, 'youtube_data_v3', $toCapture, [
                                'state'           => 'captured',
                                'lease_token'     => null,
                                'in_flight_until' => null,
                                'next_retry_at'   => null,
                                'captured_at'     => $now->toIso8601String(),
                            ]);
                            $capturedCount += count($toCapture);
                        }

                        if (!empty($toExpire)) {
                            $freshItem = ContentItem::where('id', $item->id)->lockForUpdate()->firstOrFail();
                            $this->applyMilestoneStates($freshItem, 'youtube_data_v3', $toExpire, [
                                'state'           => 'expired_missed',
                                'lease_token'     => null,
                                'in_flight_until' => null,
                                'next_retry_at'   => null,
                                'expired_at'      => $now->toIso8601String(),
                            ]);
                            $expiredCount += count($toExpire);
                        }

                        if (!empty($toRelease)) {
                            $this->releaseClaimsBackToDue([
                                [
                                    'item_id'     => $item->id,
                                    'external_id' => $item->external_id,
                                    'lease_token' => $claim['lease_token'],
                                    'labels'      => $toRelease,
                                ],
                            ], 'youtube_data_v3');
                        }
                    });
                } catch (\Throwable $e) {
                    $failedItems++;
                    $safeMsg = mb_substr($this->youtubeAdapter->sanitizeErrorMessage($e->getMessage()), 0, 200);
                    DB::transaction(function () use ($claim, $now, $safeMsg) {
                        $locked = ContentItem::where('id', $claim['item_id'])->lockForUpdate()->first();
                        if ($locked === null) {
                            return;
                        }
                        $stillValid = $this->extractStillFencedLabels(
                            $locked,
                            'youtube_data_v3',
                            $claim['labels'],
                            $claim['lease_token']
                        );
                        if (!empty($stillValid)) {
                            $this->applyMilestoneStates($locked, 'youtube_data_v3', $stillValid, [
                                'state'           => 'failed_permanent',
                                'reason'          => 'item_validation_error',
                                'last_error'      => $safeMsg,
                                'lease_token'     => null,
                                'in_flight_until' => null,
                                'updated_at'      => $now->toIso8601String(),
                            ]);
                        }
                    });
                }
            }

            return [
                'status'         => 'completed',
                'captured'       => $capturedCount,
                'expired'        => $expiredCount,
                'failed_items'   => $failedItems,
                'stale_rejected' => $staleRejected,
                'quota_units'    => $batchResult['quota_units_spent'],
            ];
        } finally {
            optional($lock)->release();
        }
    }

    private function runBoundedOnboardingDiscovery(
        PlatformConnection $connection,
        PlatformAdapterInterface $adapter,
        array $scope,
        Carbon $now,
        Lock $lock,
        int $leaseSeconds,
        string $ownershipScope
    ): array {
        $maxPages = max(1, (int) config('intelligence.youtube.max_onboarding_pages_per_job', 3));
        $cursor = $connection->catalog_next_page_token;
        $totalSynced = 0;
        $totalUnits = 0;
        $lastCoverage = $connection->catalog_coverage ?: 'none';
        $hasMore = true;

        for ($pageIdx = 0; $pageIdx < $maxPages; $pageIdx++) {
            if (!$this->renewLeaseLock($lock, $leaseSeconds)) {
                throw new RuntimeException('Lock lease lost during onboarding pagination; halting safely.');
            }

            if (!$this->quotaGuard->canSpend($scope, 1, $connection, $now)) {
                break;
            }

            $res = $adapter->fetchContentPage($connection, $cursor, 50);
            $totalUnits += $res['quota_units_spent'];
            $lastCoverage = $res['coverage'];

            foreach ($res['items'] as $dto) {
                $this->persistNormalizedDto($connection, $dto, $now, true, $ownershipScope);
                $totalSynced++;
            }

            $cursor = $res['next_page_token'];
            $hasMore = $res['has_more'];

            if (!$hasMore) {
                break;
            }
        }

        $connection->update([
            'catalog_next_page_token' => $hasMore ? $cursor : null,
            'catalog_coverage'        => $hasMore ? 'partial_chunked' : $lastCoverage,
            'catalog_backfilled_at'   => (!$hasMore && $lastCoverage === 'full_api_v3') ? $now : null,
            'last_synced_at'          => $now,
            'last_sync_error'         => null,
        ]);

        Log::info('intelligence.sync.onboarding_chunk', [
            'connection_id' => $connection->id,
            'user_id'       => $connection->user_id,
            'items_synced'  => $totalSynced,
            'has_more'      => $hasMore,
            'coverage'      => $connection->catalog_coverage,
            'quota_units'   => $totalUnits,
        ]);

        return [
            'status'       => $hasMore ? 'partial_chunked' : 'completed',
            'items_synced' => $totalSynced,
            'has_more'     => $hasMore,
            'coverage'     => $connection->catalog_coverage,
            'quota_units'  => $totalUnits,
        ];
    }

    private function runDailyDiscoveryAndActivePeriodicSync(
        PlatformConnection $connection,
        PlatformAdapterInterface $adapter,
        array $scope,
        Carbon $now,
        Lock $lock,
        int $leaseSeconds,
        string $ownershipScope
    ): array {
        if (!$this->renewLeaseLock($lock, $leaseSeconds)) {
            throw new RuntimeException('Lock lease lost prior to daily sync.');
        }

        $page = $adapter->fetchContentPage($connection, null, 50);
        $totalUnits = $page['quota_units_spent'];
        $syncedExternalIds = [];
        $syncedCount = 0;

        foreach ($page['items'] as $dto) {
            $this->persistNormalizedDto($connection, $dto, $now, true, $ownershipScope);
            $syncedExternalIds[$dto->externalId] = true;
            $syncedCount++;
        }

        // Periodic polling stops cleanly after day 30; fetch any 0..30d active items not on page 1.
        if ($scope['source_type'] !== 'rss_only') {
            $cutoff30d = $now->copy()->subDays(30);
            $activeIds = ContentItem::where('user_id', $connection->user_id)
                ->where('platform_connection_id', $connection->id)
                ->where('published_at', '>=', $cutoff30d)
                ->pluck('external_id')
                ->all();

            $remainingIds = array_values(array_diff($activeIds, array_keys($syncedExternalIds)));
            foreach (array_chunk($remainingIds, 50) as $chunkIds) {
                if (!$this->renewLeaseLock($lock, $leaseSeconds)) {
                    throw new RuntimeException('Lock lease lost during daily active chunking.');
                }
                if (!$this->quotaGuard->canSpend($scope, 1, $connection, $now)) {
                    break;
                }
                $metricsRes = $adapter->fetchContentMetrics($connection, $chunkIds);
                $totalUnits += $metricsRes['quota_units_spent'];
                foreach ($metricsRes['items'] as $dto) {
                    $this->persistNormalizedDto($connection, $dto, $now, true, $ownershipScope);
                    $syncedCount++;
                }
            }
        }

        $connection->update([
            'catalog_coverage' => $page['coverage'],
            'last_synced_at'   => $now,
            'last_sync_error'  => null,
        ]);

        return ['status' => 'completed', 'items_synced' => $syncedCount, 'quota_units' => $totalUnits];
    }

    private function runEarlyWindowPeriodicSync(
        PlatformConnection $connection,
        PlatformAdapterInterface $adapter,
        array $scope,
        Carbon $now,
        Lock $lock,
        int $leaseSeconds,
        string $ownershipScope
    ): array {
        if ($scope['source_type'] === 'rss_only') {
            return $this->runDailyDiscoveryAndActivePeriodicSync($connection, $adapter, $scope, $now, $lock, $leaseSeconds, $ownershipScope);
        }

        $cutoff72h = $now->copy()->subHours(72);
        $ids = ContentItem::where('user_id', $connection->user_id)
            ->where('platform_connection_id', $connection->id)
            ->where('published_at', '>=', $cutoff72h)
            ->pluck('external_id')
            ->all();

        $totalUnits = 0;
        $syncedCount = 0;
        foreach (array_chunk($ids, 50) as $chunkIds) {
            if (!$this->renewLeaseLock($lock, $leaseSeconds)) {
                throw new RuntimeException('Lock lease lost during 20:00 early-window check.');
            }
            if (!$this->quotaGuard->canSpend($scope, 1, $connection, $now)) {
                break;
            }
            $res = $adapter->fetchContentMetrics($connection, $chunkIds);
            $totalUnits += $res['quota_units_spent'];
            foreach ($res['items'] as $dto) {
                $this->persistNormalizedDto($connection, $dto, $now, true, $ownershipScope);
                $syncedCount++;
            }
        }

        return ['status' => 'completed', 'items_synced' => $syncedCount, 'quota_units' => $totalUnits];
    }

    private function persistNormalizedDto(
        PlatformConnection $connection,
        NormalizedContentDTO $dto,
        Carbon $capturedAt,
        bool $recordPeriodic,
        string $ownershipScope
    ): ContentItem {
        $item = $this->recorder->recordObservation(
            $connection->user_id,
            $dto->toRecorderItemData($ownershipScope),
            $dto->toRecorderMetricsData(),
            $capturedAt,
            $connection,
            $recordPeriodic,
            verifiedOwnerConnection: false
        );

        // Opportunistically mark captured milestones in milestone_states_json so scanner skips them.
        if ($item->published_at !== null) {
            $elapsedSec = max(0, $capturedAt->getTimestamp() - $item->published_at->getTimestamp());
            $capturedLabels = [];
            foreach (ContentSnapshotRecorder::MILESTONES as $label => [$targetSec, $minSec, $maxSec]) {
                if ($elapsedSec >= $minSec && $elapsedSec <= $maxSec) {
                    $capturedLabels[] = $label;
                }
            }

            if (!empty($capturedLabels) || ($dto->isLiveStream && !$item->is_live_stream)) {
                DB::transaction(function () use ($item, $dto, $capturedLabels, $capturedAt) {
                    $locked = ContentItem::where('id', $item->id)->lockForUpdate()->firstOrFail();
                    if ($dto->isLiveStream && !$locked->is_live_stream) {
                        $locked->is_live_stream = true;
                    }
                    if (!empty($capturedLabels)) {
                        $this->applyMilestoneStates($locked, $dto->sourceMode, $capturedLabels, [
                            'state'           => 'captured',
                            'lease_token'     => null,
                            'in_flight_until' => null,
                            'next_retry_at'   => null,
                            'captured_at'     => $capturedAt->toIso8601String(),
                        ], preserveSavedOnly: true);
                    } else {
                        $locked->save();
                    }
                });
            }
        }

        return $item;
    }

    /**
     * @return string[]
     */
    private function findEligibleScannerLabels(ContentItem $item, string $sourceMode, Carbon $now): array
    {
        if ($item->published_at === null) {
            return [];
        }

        $elapsed = max(0, $now->getTimestamp() - $item->published_at->getTimestamp());
        $states = is_array($item->milestone_states_json) ? $item->milestone_states_json : [];
        $capturedSnapshots = null;
        $due = [];

        foreach (ContentSnapshotRecorder::MILESTONES as $label => [$targetSec, $minSec, $maxSec]) {
            $scannerEligibleAt = max($minSec, $targetSec - 1800);
            if ($elapsed < $scannerEligibleAt || $elapsed > $maxSec) {
                continue;
            }

            $key = "{$sourceMode}:{$label}";
            $entry = $states[$key] ?? null;
            $state = is_array($entry) ? ($entry['state'] ?? 'pending') : 'pending';

            if (in_array($state, self::TERMINAL_STATES, true)) {
                continue;
            }

            if ($state === 'in_flight' && !empty($entry['in_flight_until'])) {
                if (Carbon::parse($entry['in_flight_until'])->utc()->gt($now)) {
                    continue;
                }
            }

            if ($state === 'retrying' && !empty($entry['next_retry_at'])) {
                if (Carbon::parse($entry['next_retry_at'])->utc()->gt($now)) {
                    continue;
                }
            }

            if ($capturedSnapshots === null) {
                $capturedSnapshots = $this->recorder->getCapturedMilestoneLabels($item, $sourceMode);
            }
            if (in_array($label, $capturedSnapshots, true)) {
                continue;
            }

            $due[] = $label;
        }

        return $due;
    }

    private function expireOverdueMilestones(Carbon $now): int
    {
        $minMaxSec = ContentSnapshotRecorder::MILESTONES['24h'][2]; // 100800s (28h)
        $minCutoff = $now->copy()->subSeconds($minMaxSec);
        $expiredCount = 0;

        ContentItem::where('platform', 'youtube')
            ->whereNotNull('published_at')
            ->where('published_at', '<=', $minCutoff)
            ->where(function ($outer) use ($now) {
                foreach (ContentSnapshotRecorder::MILESTONES as $label => [$targetSec, $minSec, $maxSec]) {
                    $cutoff = $now->copy()->subSeconds($maxSec);
                    $statePath = 'milestone_states_json->youtube_data_v3:' . $label . '->state';
                    $outer->orWhere(function ($q) use ($cutoff, $statePath) {
                        $q->where('published_at', '<=', $cutoff)
                            ->where(function ($inner) use ($statePath) {
                                $inner->whereNull($statePath)
                                    ->orWhereNotIn($statePath, self::TERMINAL_STATES);
                            });
                    });
                }
            })
            ->orderBy('id', 'asc')
            ->chunkById(100, function ($items) use ($now, &$expiredCount) {
                foreach ($items as $item) {
                    DB::transaction(function () use ($item, $now, &$expiredCount) {
                        $locked = ContentItem::where('id', $item->id)->lockForUpdate()->first();
                        if ($locked === null || $locked->published_at === null) {
                            return;
                        }

                        $elapsed = max(0, $now->getTimestamp() - $locked->published_at->getTimestamp());
                        $states = is_array($locked->milestone_states_json) ? $locked->milestone_states_json : [];
                        $toExpire = [];
                        $toMarkCaptured = [];

                        foreach (ContentSnapshotRecorder::MILESTONES as $label => [$targetSec, $minSec, $maxSec]) {
                            if ($elapsed <= $maxSec) {
                                continue;
                            }
                            $key = "youtube_data_v3:{$label}";
                            $state = $states[$key]['state'] ?? null;
                            if ($state !== null && in_array($state, self::TERMINAL_STATES, true)) {
                                continue;
                            }

                            $snapshotExists = ContentMetricSnapshot::where('content_item_id', $locked->id)
                                ->where('idempotency_key', $this->recorder->buildMilestoneKey('youtube_data_v3', $label))
                                ->exists();

                            if ($snapshotExists) {
                                $toMarkCaptured[] = $label;
                            } else {
                                $toExpire[] = $label;
                            }
                        }

                        if (!empty($toMarkCaptured)) {
                            $this->applyMilestoneStates($locked, 'youtube_data_v3', $toMarkCaptured, [
                                'state'           => 'captured',
                                'lease_token'     => null,
                                'in_flight_until' => null,
                                'next_retry_at'   => null,
                                'captured_at'     => $now->toIso8601String(),
                            ]);
                        }

                        if (!empty($toExpire)) {
                            $locked = ContentItem::where('id', $locked->id)->lockForUpdate()->firstOrFail();
                            $this->applyMilestoneStates($locked, 'youtube_data_v3', $toExpire, [
                                'state'           => 'expired_missed',
                                'lease_token'     => null,
                                'in_flight_until' => null,
                                'next_retry_at'   => null,
                                'expired_at'      => $now->toIso8601String(),
                            ]);
                            $expiredCount += count($toExpire);
                        }
                    });
                }
            });

        return $expiredCount;
    }

    /**
     * Atomically lock target ContentItem rows in ascending ID order and assign a UUID lease_token.
     *
     * @param  array<int, array{item_id:int, external_id:string, labels:string[]}>  $chunk
     * @return array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>
     */
    private function claimMilestoneBatch(array $chunk, string $sourceMode, Carbon $now, int $leaseSeconds): array
    {
        usort($chunk, fn ($a, $b) => $a['item_id'] <=> $b['item_id']);
        $itemIds = array_column($chunk, 'item_id');

        return DB::transaction(function () use ($chunk, $itemIds, $sourceMode, $now, $leaseSeconds) {
            $lockedItems = ContentItem::whereIn('id', $itemIds)
                ->orderBy('id', 'asc')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $claimed = [];
            $leaseUntil = $now->copy()->addSeconds($leaseSeconds)->toIso8601String();

            foreach ($chunk as $candidate) {
                $item = $lockedItems->get($candidate['item_id']);
                if ($item === null) {
                    continue;
                }

                $eligible = $this->findEligibleScannerLabels($item, $sourceMode, $now);
                if (empty($eligible)) {
                    continue;
                }

                $token = (string) Str::uuid();
                $states = is_array($item->milestone_states_json) ? $item->milestone_states_json : [];

                foreach ($eligible as $label) {
                    $key = "{$sourceMode}:{$label}";
                    $prevAttempts = (int) ($states[$key]['attempts'] ?? 0);
                    $states[$key] = array_merge($states[$key] ?? [], [
                        'state'           => 'in_flight',
                        'attempts'        => $prevAttempts + 1,
                        'lease_token'     => $token,
                        'in_flight_until' => $leaseUntil,
                        'last_attempt_at' => $now->toIso8601String(),
                    ]);
                }

                $item->milestone_states_json = $states;
                $item->save();

                $claimed[] = [
                    'item_id'     => $item->id,
                    'external_id' => $item->external_id,
                    'lease_token' => $token,
                    'labels'      => $eligible,
                ];
            }

            return $claimed;
        });
    }

    /**
     * @param  array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>  $claims
     * @return array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>
     */
    private function filterValidFencedClaims(array $claims, string $sourceMode): array
    {
        $items = ContentItem::whereIn('id', array_column($claims, 'item_id'))->get()->keyBy('id');
        $valid = [];

        foreach ($claims as $claim) {
            $item = $items->get($claim['item_id']);
            if ($item === null) {
                continue;
            }
            $stillValid = $this->extractStillFencedLabels($item, $sourceMode, $claim['labels'], $claim['lease_token']);
            if (!empty($stillValid)) {
                $claim['labels'] = $stillValid;
                $valid[] = $claim;
            }
        }

        return $valid;
    }

    /**
     * @param  string[]  $labels
     * @return string[]
     */
    private function extractStillFencedLabels(ContentItem $item, string $sourceMode, array $labels, string $expectedToken): array
    {
        $states = is_array($item->milestone_states_json) ? $item->milestone_states_json : [];
        $valid = [];

        foreach ($labels as $label) {
            $entry = $states["{$sourceMode}:{$label}"] ?? null;
            if (!is_array($entry)) {
                continue;
            }
            if (($entry['state'] ?? null) !== 'in_flight') {
                continue;
            }
            if (($entry['lease_token'] ?? null) !== $expectedToken) {
                continue;
            }
            $valid[] = $label;
        }

        return $valid;
    }

    private function handleTransientBatchFailure(
        array $claims,
        string $sourceMode,
        string $principal,
        int $anchorConnectionId,
        Carbon $now,
        string $errorMessage
    ): void {
        $backoff = config('intelligence.youtube.retry_backoff_seconds', [60, 300, 900]);
        $maxRetries = (int) config('intelligence.youtube.max_retries', 3);
        $safeError = mb_substr($this->youtubeAdapter->sanitizeErrorMessage($errorMessage), 0, 200);
        $retryByDelay = [];

        DB::transaction(function () use (
            $claims,
            $sourceMode,
            $now,
            $backoff,
            $maxRetries,
            $safeError,
            &$retryByDelay
        ) {
            $lockedItems = ContentItem::whereIn('id', array_column($claims, 'item_id'))
                ->orderBy('id', 'asc')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            foreach ($claims as $claim) {
                $item = $lockedItems->get($claim['item_id']);
                if ($item === null) {
                    continue;
                }

                $verifiedLabels = $this->extractStillFencedLabels($item, $sourceMode, $claim['labels'], $claim['lease_token']);
                if (empty($verifiedLabels)) {
                    continue;
                }

                $states = is_array($item->milestone_states_json) ? $item->milestone_states_json : [];
                $retryingLabels = [];
                $maxDelayForItem = null;

                foreach ($verifiedLabels as $label) {
                    $key = "{$sourceMode}:{$label}";
                    $attempts = (int) ($states[$key]['attempts'] ?? 1);

                    // 1 primary attempt (attempts=1) + up to 3 retries (attempts=2,3,4)
                    if ($attempts <= $maxRetries) {
                        $delaySec = (int) ($backoff[$attempts - 1] ?? end($backoff));
                        $states[$key] = array_merge($states[$key], [
                            'state'           => 'retrying',
                            'lease_token'     => null,
                            'in_flight_until' => null,
                            'next_retry_at'   => $now->copy()->addSeconds($delaySec)->toIso8601String(),
                            'last_error'      => $safeError,
                        ]);
                        $retryingLabels[] = $label;
                        $maxDelayForItem = $maxDelayForItem === null ? $delaySec : max($maxDelayForItem, $delaySec);
                    } else {
                        $states[$key] = array_merge($states[$key], [
                            'state'           => 'failed_permanent',
                            'lease_token'     => null,
                            'in_flight_until' => null,
                            'next_retry_at'   => null,
                            'last_error'      => $safeError,
                        ]);
                    }
                }

                $item->milestone_states_json = $states;
                $item->save();

                if (!empty($retryingLabels) && $maxDelayForItem !== null) {
                    $retryByDelay[$maxDelayForItem][] = [
                        'item_id'     => $item->id,
                        'external_id' => $item->external_id,
                        'labels'      => $retryingLabels,
                    ];
                }
            }
        });

        // Schedule delayed retry jobs cleanly on async queue drivers or QueueFake (avoiding infinite sync recursion).
        $isAsyncOrFaked = config('queue.default') !== 'sync'
            || app('queue') instanceof \Illuminate\Support\Testing\Fakes\QueueFake;

        if ($isAsyncOrFaked) {
            foreach ($retryByDelay as $delaySec => $retryingChunk) {
                $leaseSeconds = (int) config('intelligence.youtube.lock_lease_seconds', 300);
                $reclaimed = $this->claimRetryingBatchForDelayedDispatch($retryingChunk, $sourceMode, $now, $leaseSeconds, (int) $delaySec);
                if (!empty($reclaimed)) {
                    ScanDueMilestonesJob::dispatch($principal, $anchorConnectionId, $reclaimed)
                        ->delay($now->copy()->addSeconds((int) $delaySec));
                }
            }
        }
    }

    /**
     * @param  array<int, array{item_id:int, external_id:string, labels:string[]}>  $chunk
     * @return array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>
     */
    private function claimRetryingBatchForDelayedDispatch(array $chunk, string $sourceMode, Carbon $now, int $leaseSeconds, int $delaySec): array
    {
        usort($chunk, fn ($a, $b) => $a['item_id'] <=> $b['item_id']);

        return DB::transaction(function () use ($chunk, $sourceMode, $now, $leaseSeconds, $delaySec) {
            $lockedItems = ContentItem::whereIn('id', array_column($chunk, 'item_id'))
                ->orderBy('id', 'asc')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            $claimed = [];
            foreach ($chunk as $candidate) {
                $item = $lockedItems->get($candidate['item_id']);
                if ($item === null) {
                    continue;
                }
                $states = is_array($item->milestone_states_json) ? $item->milestone_states_json : [];
                $token = (string) Str::uuid();
                $valid = [];

                foreach ($candidate['labels'] as $label) {
                    $key = "{$sourceMode}:{$label}";
                    if (($states[$key]['state'] ?? null) !== 'retrying') {
                        continue;
                    }
                    $states[$key] = array_merge($states[$key], [
                        'state'           => 'in_flight',
                        'attempts'        => (int) ($states[$key]['attempts'] ?? 1) + 1,
                        'lease_token'     => $token,
                        'in_flight_until' => $now->copy()->addSeconds($delaySec + $leaseSeconds)->toIso8601String(),
                    ]);
                    $valid[] = $label;
                }

                if (!empty($valid)) {
                    $item->milestone_states_json = $states;
                    $item->save();
                    $claimed[] = [
                        'item_id'     => $item->id,
                        'external_id' => $item->external_id,
                        'lease_token' => $token,
                        'labels'      => $valid,
                    ];
                }
            }

            return $claimed;
        });
    }

    /**
     * Revert in-flight claims back to 'due' WITHOUT incrementing or resetting retry count on quotaExceeded.
     *
     * @param  array<int, array{item_id:int, external_id:string, lease_token:string, labels:string[]}>  $claims
     */
    private function releaseClaimsBackToDue(array $claims, string $sourceMode): void
    {
        DB::transaction(function () use ($claims, $sourceMode) {
            $lockedItems = ContentItem::whereIn('id', array_column($claims, 'item_id'))
                ->orderBy('id', 'asc')
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            foreach ($claims as $claim) {
                $item = $lockedItems->get($claim['item_id']);
                if ($item === null) {
                    continue;
                }
                $verifiedLabels = $this->extractStillFencedLabels($item, $sourceMode, $claim['labels'], $claim['lease_token']);
                if (empty($verifiedLabels)) {
                    continue;
                }

                $states = is_array($item->milestone_states_json) ? $item->milestone_states_json : [];
                foreach ($verifiedLabels as $label) {
                    $key = "{$sourceMode}:{$label}";
                    $prevAttempts = max(0, ((int) ($states[$key]['attempts'] ?? 1)) - 1);
                    $states[$key] = array_merge($states[$key], [
                        'state'           => 'due',
                        'attempts'        => $prevAttempts,
                        'lease_token'     => null,
                        'in_flight_until' => null,
                    ]);
                }
                $item->milestone_states_json = $states;
                $item->save();
            }
        });
    }

    private function renewLeaseLock(Lock $lock, int $leaseSeconds): bool
    {
        if ($lock->refresh($leaseSeconds)) {
            return true;
        }

        // MySQL PDO reports 0 affected rows when updating expiration to the exact same UNIX second.
        // Retrying with +1s alters the column value so live owner/unexpired rows succeed while stolen/expired locks still fail.
        if ($lock instanceof DatabaseLock && $lock->refresh($leaseSeconds + 1)) {
            return true;
        }

        return false;
    }

    /**
     * Merge only target milestone keys inside locked JSON, preserving all sibling keys safely.
     *
     * @param  string[]  $labels
     * @param  array<string, mixed>  $patch
     */
    private function applyMilestoneStates(
        ContentItem $lockedItem,
        string $sourceMode,
        array $labels,
        array $patch,
        bool $preserveSavedOnly = false
    ): void {
        $states = is_array($lockedItem->milestone_states_json) ? $lockedItem->milestone_states_json : [];
        foreach ($labels as $label) {
            $key = "{$sourceMode}:{$label}";
            if ($preserveSavedOnly && ($states[$key]['state'] ?? null) === 'failed_permanent') {
                continue;
            }
            $states[$key] = array_merge($states[$key] ?? ['attempts' => 0], $patch);
        }
        $lockedItem->milestone_states_json = $states;
        $lockedItem->save();
    }
}
