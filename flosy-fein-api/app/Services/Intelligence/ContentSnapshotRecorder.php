<?php

namespace App\Services\Intelligence;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentRecommendation;
use App\Models\Goal;
use App\Models\PlatformConnection;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Persists canonical multi-platform content records, immutable periodic observations,
 * source-scoped milestone pointers, and monotonic per-metric latest provenance caches.
 */
class ContentSnapshotRecorder
{
    /**
     * Milestone targets & tolerance bounds in seconds: label => [target, min, max].
     */
    public const MILESTONES = [
        '24h'  => [86400, 72000, 100800],         // 20h .. 28h
        '48h'  => [172800, 158400, 194400],      // 44h .. 54h
        '7d'   => [604800, 576000, 633600],      // 160h .. 176h
        '30d'  => [2592000, 2548800, 2635200],   // 708h .. 732h
        '90d'  => [7776000, 7516800, 8035200],   // 87d .. 93d
        '365d' => [31536000, 30931200, 32140800], // 358d .. 372d
    ];

    private const NULLABLE_INT_METRICS = [
        'views',
        'unique_reach',
        'impressions',
        'likes',
        'comments',
        'shares',
        'saves',
    ];

    /**
     * Record a content item observation idempotently with source-scoped periodic/milestone keys.
     *
     * @param  array<string, mixed>  $itemData
     * @param  array<string, mixed>  $metricsData
     */
    public function recordObservation(
        User|int $user,
        array $itemData,
        array $metricsData,
        CarbonInterface $capturedAtUtc,
        ?PlatformConnection $connection = null,
        bool $recordPeriodic = true,
        bool $verifiedOwnerConnection = false
    ): ContentItem {
        $userId = $user instanceof User ? (int) $user->id : (int) $user;
        $capturedAt = Carbon::instance($capturedAtUtc)->utc();

        $platform = strtolower(trim((string) ($itemData['platform'] ?? ($connection?->platform ?? ''))));
        $externalId = trim((string) ($itemData['external_id'] ?? ''));
        $url = trim((string) ($itemData['url'] ?? ''));
        $title = trim((string) ($itemData['title_or_caption'] ?? ''));
        $sourceMode = trim((string) ($metricsData['source_mode'] ?? ''));

        $this->validateRequiredInputs($userId, $platform, $externalId, $url, $title, $sourceMode);

        $explicitItemAccountId = isset($itemData['external_account_id']) ? trim((string) $itemData['external_account_id']) : null;
        if ($explicitItemAccountId === '') {
            $explicitItemAccountId = null;
        }

        if ($connection !== null) {
            $this->assertConnectionMatchesRequest($connection, $userId, $platform, $explicitItemAccountId);
        }

        $ownershipScope = (string) ($itemData['ownership_scope'] ?? ($connection ? 'owned' : 'competitor'));
        if (!in_array($ownershipScope, ContentItem::OWNERSHIP_SCOPES, true)) {
            throw new InvalidArgumentException("Invalid ownership_scope: {$ownershipScope}");
        }

        $discoverySource = (string) ($itemData['discovery_source'] ?? $sourceMode);
        if (!in_array($discoverySource, ContentItem::DISCOVERY_SOURCES, true)) {
            throw new InvalidArgumentException("Invalid discovery_source: {$discoverySource}");
        }

        $incomingFormat = strtolower(trim((string) ($itemData['format'] ?? 'unknown')));
        if (!in_array($incomingFormat, ContentItem::FORMATS, true)) {
            throw new InvalidArgumentException("Invalid content format: {$incomingFormat}");
        }

        $publishedAt = isset($itemData['published_at']) && $itemData['published_at'] !== null
            ? Carbon::parse($itemData['published_at'])->utc()
            : null;
        $durationSec = array_key_exists('duration_sec', $itemData) && $itemData['duration_sec'] !== null
            ? max(0, (int) $itemData['duration_sec'])
            : null;

        // 1. Ensure canonical ContentItem row exists without silently swallowing real DB errors.
        $insertAccountId = $explicitItemAccountId ?? ($connection?->external_account_id);
        $this->ensureContentItemExists([
            'user_id'                => $userId,
            'platform_connection_id' => $connection?->id,
            'platform'               => $platform,
            'ownership_scope'        => $ownershipScope,
            'discovery_source'       => $discoverySource,
            'external_account_id'    => $insertAccountId,
            'format'                 => $incomingFormat,
            'external_id'            => $externalId,
            'url'                    => $url,
            'title_or_caption'       => $title,
            'duration_sec'           => $durationSec,
            'published_at'           => $publishedAt,
            'tokens_json'            => $itemData['tokens_json'] ?? null,
            'angle_tag'              => $itemData['angle_tag'] ?? null,
        ]);

        // 2. Lock row, enforce ownership consistency, insert periodic/milestone rows, update latest provenance.
        return DB::transaction(function () use (
            $userId,
            $platform,
            $externalId,
            $url,
            $title,
            $durationSec,
            $publishedAt,
            $incomingFormat,
            $explicitItemAccountId,
            $connection,
            $metricsData,
            $sourceMode,
            $capturedAt,
            $recordPeriodic,
            $verifiedOwnerConnection,
            $itemData
        ) {
            $item = ContentItem::where('user_id', $userId)
                ->where('platform', $platform)
                ->where('external_id', $externalId)
                ->lockForUpdate()
                ->firstOrFail();

            $originalAccountId = $item->external_account_id;
            $this->assertLockedItemConsistency($item, $connection, $explicitItemAccountId);

            // Preserve initial discovery_source immutably; guard metadata monotonically against stale observations.
            $isNewerOrEqual = $item->latest_synced_at === null || $capturedAt->gte($item->latest_synced_at);

            if ($isNewerOrEqual) {
                $item->url = $url !== '' ? $url : $item->url;
                $item->title_or_caption = $title !== '' ? $title : $item->title_or_caption;
                $item->duration_sec = $durationSec ?? $item->duration_sec;
                $item->published_at = $publishedAt ?? $item->published_at;
                if (array_key_exists('tokens_json', $itemData) && $itemData['tokens_json'] !== null) {
                    $item->tokens_json = $itemData['tokens_json'];
                }
                if (array_key_exists('angle_tag', $itemData) && $itemData['angle_tag'] !== null) {
                    $item->angle_tag = $itemData['angle_tag'];
                }
            } else {
                // Stale observation: never overwrite non-null metadata; allow filling genuinely null fields only.
                if ($item->url === '' && $url !== '') {
                    $item->url = $url;
                }
                if ($item->title_or_caption === '' && $title !== '') {
                    $item->title_or_caption = $title;
                }
                if ($item->duration_sec === null && $durationSec !== null) {
                    $item->duration_sec = $durationSec;
                }
                if ($item->published_at === null && $publishedAt !== null) {
                    $item->published_at = $publishedAt;
                }
                if ($item->tokens_json === null && array_key_exists('tokens_json', $itemData) && $itemData['tokens_json'] !== null) {
                    $item->tokens_json = $itemData['tokens_json'];
                }
                if ($item->angle_tag === null && array_key_exists('angle_tag', $itemData) && $itemData['angle_tag'] !== null) {
                    $item->angle_tag = $itemData['angle_tag'];
                }
            }

            if ($item->external_account_id === null && $explicitItemAccountId !== null) {
                $item->external_account_id = $explicitItemAccountId;
            }

            if ($item->format === 'unknown' && $incomingFormat !== 'unknown') {
                $item->format = $incomingFormat;
            }

            if ($connection !== null) {
                // Independent non-connection account match: either original stored ID or explicit itemData ID matches connection.
                $hasIndependentAccountMatch = ($originalAccountId !== null && $originalAccountId === $connection->external_account_id)
                    || ($explicitItemAccountId !== null && $explicitItemAccountId === $connection->external_account_id);

                if (
                    $item->platform_connection_id === null
                    && ($item->ownership_scope === 'owned' || $hasIndependentAccountMatch)
                ) {
                    $item->platform_connection_id = $connection->id;
                }

                if (
                    $verifiedOwnerConnection
                    && $hasIndependentAccountMatch
                    && $connection->auth_mode === 'oauth'
                    && $connection->status === 'active'
                ) {
                    $item->platform_connection_id = $connection->id;
                    $item->external_account_id = $item->external_account_id ?? $connection->external_account_id;
                    $item->ownership_scope = 'owned';
                }
            }

            $secondsSincePublish = $item->published_at
                ? max(0, $capturedAt->getTimestamp() - $item->published_at->getTimestamp())
                : null;

            $sanitized = $this->sanitizeMetrics($metricsData, $sourceMode);

            if ($recordPeriodic) {
                $periodicKey = $this->buildPeriodicKey($sourceMode, $capturedAt);
                $this->createSnapshotIgnoringDuplicate([
                    'content_item_id'       => $item->id,
                    'snapshot_type'         => 'periodic',
                    'milestone_label'       => null,
                    'target_offset_sec'     => null,
                    'idempotency_key'       => $periodicKey,
                    'seconds_since_publish' => $secondsSincePublish,
                    'captured_at'           => $capturedAt,
                    ...$sanitized,
                ]);
            }

            if ($secondsSincePublish !== null) {
                $this->upsertDueMilestones($item->id, $sourceMode, $secondsSincePublish, $capturedAt, $sanitized);
            }

            $this->updateLatestMetricsCache($item, $sanitized, $sourceMode, $capturedAt);
            $item->save();

            return $item;
        });
    }

    /**
     * Return already-captured milestone labels for reuse checks before making external API calls.
     *
     * @return string[]
     */
    public function getCapturedMilestoneLabels(ContentItem $item, string $sourceMode): array
    {
        return ContentMetricSnapshot::where('content_item_id', $item->id)
            ->where('snapshot_type', 'milestone')
            ->where('source_mode', $sourceMode)
            ->whereNotNull('milestone_label')
            ->pluck('milestone_label')
            ->all();
    }

    /**
     * Safely disconnect/revoke a connection without erasing historical content items or snapshots.
     */
    public function disconnectConnection(PlatformConnection $connection, string $targetStatus = 'disconnected'): PlatformConnection
    {
        if (!in_array($targetStatus, ['disconnected', 'revoked'], true)) {
            throw new InvalidArgumentException("Invalid disconnect status: {$targetStatus}");
        }

        $connection->update([
            'status'           => $targetStatus,
            'access_token'     => null,
            'refresh_token'    => null,
            'token_expires_at' => null,
        ]);

        return $connection->fresh();
    }

    /**
     * Enforce strict user_id and platform equality across Recommendation relationships.
     */
    public function linkRecommendation(
        ContentRecommendation $recommendation,
        ?Goal $goal = null,
        ?ContentItem $contentItem = null,
        ?PlatformConnection $connection = null,
        ?string $matchMethod = null
    ): ContentRecommendation {
        return DB::transaction(function () use ($recommendation, $goal, $contentItem, $connection, $matchMethod) {
            $lockedRec = ContentRecommendation::where('id', $recommendation->id)
                ->where('user_id', $recommendation->user_id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($goal !== null) {
                $lockedGoal = Goal::where('id', $goal->id)->lockForUpdate()->firstOrFail();
                if ((int) $lockedGoal->user_id !== (int) $lockedRec->user_id) {
                    throw new InvalidArgumentException('Cross-user Goal ownership mismatch.');
                }
                $lockedRec->goal_id = $lockedGoal->id;
            }

            if ($connection !== null) {
                $lockedConn = PlatformConnection::where('id', $connection->id)->lockForUpdate()->firstOrFail();
                if ((int) $lockedConn->user_id !== (int) $lockedRec->user_id) {
                    throw new InvalidArgumentException('Cross-user PlatformConnection ownership mismatch.');
                }
                if ($lockedConn->platform !== $lockedRec->platform) {
                    throw new InvalidArgumentException('PlatformConnection platform mismatch with recommendation.');
                }
                $lockedRec->platform_connection_id = $lockedConn->id;
            }

            if ($contentItem !== null) {
                $lockedItem = ContentItem::where('id', $contentItem->id)->lockForUpdate()->firstOrFail();
                if ((int) $lockedItem->user_id !== (int) $lockedRec->user_id) {
                    throw new InvalidArgumentException('Cross-user ContentItem ownership mismatch.');
                }
                if ($lockedItem->platform !== $lockedRec->platform) {
                    throw new InvalidArgumentException('ContentItem platform mismatch with recommendation.');
                }
                $lockedRec->linked_content_item_id = $lockedItem->id;
                if ($matchMethod !== null) {
                    $lockedRec->match_method = $matchMethod;
                }
            }

            $lockedRec->save();

            return $lockedRec;
        });
    }

    public function buildPeriodicKey(string $sourceMode, CarbonInterface $capturedAtUtc): string
    {
        return 'periodic:' . $sourceMode . ':' . Carbon::instance($capturedAtUtc)->utc()->format('Y-m-d-H');
    }

    public function buildMilestoneKey(string $sourceMode, string $label): string
    {
        return 'milestone:' . $sourceMode . ':' . $label;
    }

    private function upsertDueMilestones(
        int $contentItemId,
        string $sourceMode,
        int $secondsSincePublish,
        Carbon $capturedAt,
        array $sanitized
    ): void {
        foreach (self::MILESTONES as $label => [$targetSec, $minSec, $maxSec]) {
            if ($secondsSincePublish < $minSec || $secondsSincePublish > $maxSec) {
                continue;
            }

            $offset = abs($secondsSincePublish - $targetSec);
            $key = $this->buildMilestoneKey($sourceMode, $label);

            $existing = ContentMetricSnapshot::where('content_item_id', $contentItemId)
                ->where('idempotency_key', $key)
                ->lockForUpdate()
                ->first();

            if ($existing === null) {
                $created = $this->createSnapshotIgnoringDuplicate([
                    'content_item_id'       => $contentItemId,
                    'snapshot_type'         => 'milestone',
                    'milestone_label'       => $label,
                    'target_offset_sec'     => $offset,
                    'idempotency_key'       => $key,
                    'seconds_since_publish' => $secondsSincePublish,
                    'captured_at'           => $capturedAt,
                    ...$sanitized,
                ]);

                // If another concurrent worker won the insert race, re-lock and refine strictly if needed.
                if (!$created) {
                    $raced = ContentMetricSnapshot::where('content_item_id', $contentItemId)
                        ->where('idempotency_key', $key)
                        ->lockForUpdate()
                        ->first();
                    if ($raced !== null && ($raced->target_offset_sec === null || $offset < $raced->target_offset_sec)) {
                        $raced->update([
                            'target_offset_sec'     => $offset,
                            'seconds_since_publish' => $secondsSincePublish,
                            'captured_at'           => $capturedAt,
                            ...$sanitized,
                        ]);
                    }
                }
            } elseif ($existing->target_offset_sec === null || $offset < $existing->target_offset_sec) {
                $existing->update([
                    'target_offset_sec'     => $offset,
                    'seconds_since_publish' => $secondsSincePublish,
                    'captured_at'           => $capturedAt,
                    ...$sanitized,
                ]);
            }
        }
    }

    private function updateLatestMetricsCache(
        ContentItem $item,
        array $sanitized,
        string $sourceMode,
        Carbon $capturedAt
    ): void {
        if ($item->latest_synced_at === null || $capturedAt->gte($item->latest_synced_at)) {
            $item->latest_synced_at = $capturedAt;
        }

        $provenance = is_array($item->latest_metric_provenance_json) ? $item->latest_metric_provenance_json : [];
        foreach (['views' => 'latest_views', 'likes' => 'latest_likes', 'comments' => 'latest_comments'] as $metricKey => $column) {
            if ($sanitized[$metricKey] === null) {
                continue;
            }

            $prevTs = isset($provenance[$metricKey]['captured_at'])
                ? Carbon::parse($provenance[$metricKey]['captured_at'])->utc()
                : null;

            if ($prevTs === null || $capturedAt->gte($prevTs)) {
                $item->{$column} = $sanitized[$metricKey];
                $provenance[$metricKey] = [
                    'source'      => $sourceMode,
                    'captured_at' => $capturedAt->toIso8601String(),
                ];
            }
        }

        $item->latest_metric_provenance_json = $provenance ?: null;
    }

    private function validateRequiredInputs(
        int $userId,
        string $platform,
        string $externalId,
        string $url,
        string $title,
        string $sourceMode
    ): void {
        if ($userId <= 0) {
            throw new InvalidArgumentException('Valid user_id is required.');
        }
        if (!in_array($platform, PlatformConnection::PLATFORMS, true)) {
            throw new InvalidArgumentException("Unsupported platform: {$platform}");
        }
        if ($externalId === '' || $url === '' || $title === '' || $sourceMode === '') {
            throw new InvalidArgumentException('external_id, url, title_or_caption, and source_mode are required.');
        }
    }

    private function assertConnectionMatchesRequest(
        PlatformConnection $connection,
        int $userId,
        string $platform,
        ?string $itemAccountId
    ): void {
        if ((int) $connection->user_id !== $userId) {
            throw new InvalidArgumentException('PlatformConnection does not belong to the specified user.');
        }
        if ($connection->platform !== $platform) {
            throw new InvalidArgumentException('PlatformConnection platform does not match content item platform.');
        }
        if ($itemAccountId !== null && $connection->external_account_id !== $itemAccountId) {
            throw new InvalidArgumentException('ContentItem external_account_id does not match PlatformConnection.');
        }
    }

    private function assertLockedItemConsistency(
        ContentItem $item,
        ?PlatformConnection $connection,
        ?string $itemAccountId
    ): void {
        if ($connection === null) {
            return;
        }
        if ((int) $item->user_id !== (int) $connection->user_id) {
            throw new InvalidArgumentException('Locked ContentItem user mismatch with PlatformConnection.');
        }
        if ($item->platform !== $connection->platform) {
            throw new InvalidArgumentException('Locked ContentItem platform mismatch with PlatformConnection.');
        }
        $effectiveAccountId = $item->external_account_id ?? $itemAccountId;
        if ($effectiveAccountId !== null && $connection->external_account_id !== $effectiveAccountId) {
            throw new InvalidArgumentException('Locked ContentItem external_account_id mismatch with PlatformConnection.');
        }
    }

    private function sanitizeMetrics(array $metricsData, string $sourceMode): array
    {
        $clean = [
            'source_mode'           => $sourceMode,
            'metric_schema_version' => (string) ($metricsData['metric_schema_version'] ?? 'v1'),
            'ctr'                   => array_key_exists('ctr', $metricsData) && $metricsData['ctr'] !== null ? round((float) $metricsData['ctr'], 3) : null,
            'avg_watch_sec'         => array_key_exists('avg_watch_sec', $metricsData) && $metricsData['avg_watch_sec'] !== null ? round((float) $metricsData['avg_watch_sec'], 2) : null,
            'platform_extras_json'  => $metricsData['platform_extras_json'] ?? null,
        ];

        foreach (self::NULLABLE_INT_METRICS as $field) {
            $clean[$field] = array_key_exists($field, $metricsData) && $metricsData[$field] !== null
                ? max(0, (int) $metricsData[$field])
                : null;
        }

        return $clean;
    }

    private function ensureContentItemExists(array $attributes): void
    {
        try {
            ContentItem::create($attributes);
        } catch (QueryException $e) {
            if (!$this->isUniqueConstraintViolation($e)) {
                throw $e;
            }
        }
    }

    private function createSnapshotIgnoringDuplicate(array $attributes): bool
    {
        try {
            ContentMetricSnapshot::create($attributes);
            return true;
        } catch (QueryException $e) {
            if ($this->isUniqueConstraintViolation($e)) {
                return false;
            }
            throw $e;
        }
    }

    private function isUniqueConstraintViolation(QueryException $e): bool
    {
        $driverCode = $e->errorInfo[1] ?? null;
        $sqlState = $e->errorInfo[0] ?? $e->getCode();

        // MySQL ER_DUP_ENTRY (1062)
        if ($driverCode === 1062) {
            return true;
        }

        // SQLite SQLSTATE 23000 specifically for UNIQUE violations (never suppress NOT NULL / FOREIGN KEY / CHECK).
        if ((string) $sqlState === '23000' && str_contains($e->getMessage(), 'UNIQUE constraint failed')) {
            return true;
        }

        return false;
    }
}
