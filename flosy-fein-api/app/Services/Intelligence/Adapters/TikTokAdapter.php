<?php

namespace App\Services\Intelligence\Adapters;

use App\Models\PlatformConnection;
use App\Services\Intelligence\Adapters\Concerns\SyncsPaginatedCatalog;
use App\Services\Intelligence\ContentSnapshotRecorder;
use App\Services\Intelligence\Contracts\PlatformAdapterInterface;
use App\Services\Intelligence\DTOs\NormalizedAccountDTO;
use App\Services\Intelligence\DTOs\NormalizedContentDTO;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * TikTok Display API v2 Adapter (Phase 7).
 * Tolerates partial OAuth scopes gracefully (e.g., if user.info.stats is denied,
 * video.list continues syncing available video metrics without crashing).
 */
class TikTokAdapter implements PlatformAdapterInterface
{
    use SyncsPaginatedCatalog;
    public function __construct(protected ContentSnapshotRecorder $recorder)
    {
    }

    public function platform(): string
    {
        return 'tiktok';
    }

    public function capabilities(): array
    {
        return [
            'paginated_backfill' => true,
            'duration'           => true,
            'views'              => true,
            'likes'              => true,
            'comments'           => true,
            'shares'             => true,
            'impressions'        => false,
        ];
    }

    public function discoverAccount(PlatformConnection $connection, string $identifier): NormalizedAccountDTO
    {
        $token = (string) $connection->access_token;
        if ($token === '') {
            throw new RuntimeException('TikTok OAuth token is required.', 401);
        }

        // Basic profile first; tolerate denied user.info.stats scope cleanly
        $profileRes = Http::timeout(8)->withToken($token)->get('https://open.tiktokapis.com/v2/user/info/', [
            'fields' => 'open_id,union_id,display_name,username',
        ]);

        if (!$profileRes->successful() || empty($profileRes->json('data.user.open_id'))) {
            throw new RuntimeException('Unable to verify TikTok user profile.', $profileRes->status() ?: 422);
        }

        $user = $profileRes->json('data.user');
        $followers = null;

        // Optional stats scope check (non-fatal if denied)
        try {
            $statsRes = Http::timeout(6)->withToken($token)->get('https://open.tiktokapis.com/v2/user/info/', [
                'fields' => 'follower_count,likes_count,video_count',
            ]);
            if ($statsRes->successful()) {
                $followers = $statsRes->json('data.user.follower_count');
            }
        } catch (\Throwable) {
        }

        return new NormalizedAccountDTO(
            platform: 'tiktok',
            externalAccountId: (string) $user['open_id'],
            accountHandle: !empty($user['username']) ? '@' . ltrim((string) $user['username'], '@') : null,
            accountName: $user['display_name'] ?? null,
            accountType: 'creator',
            timezone: null,
            sourceMode: 'tiktok_display',
            metadata: [
                'followers_count' => $followers !== null ? (int) $followers : null,
            ]
        );
    }

    public function fetchContentPage(PlatformConnection $connection, ?string $pageToken = null, int $maxResults = 20): array
    {
        $token = (string) $connection->access_token;
        if ($token === '') {
            throw new RuntimeException('TikTok OAuth token is missing.', 401);
        }

        $body = ['max_count' => max(1, min(20, $maxResults))];
        if ($pageToken !== null && $pageToken !== '' && is_numeric($pageToken)) {
            $body['cursor'] = (int) $pageToken;
        }

        $res = Http::timeout(8)
            ->withToken($token)
            ->post('https://open.tiktokapis.com/v2/video/list/?fields=id,title,video_description,duration,create_time,share_url,view_count,like_count,comment_count,share_count', $body);

        if (!$res->successful()) {
            throw new RuntimeException('TikTok video.list failed (HTTP ' . $res->status() . ').', $res->status());
        }

        $data = $res->json('data') ?? [];
        $items = [];

        foreach ($data['videos'] ?? [] as $vid) {
            $id = trim((string) ($vid['id'] ?? ''));
            if ($id === '') {
                continue;
            }

            $items[] = new NormalizedContentDTO(
                platform: 'tiktok',
                externalId: $id,
                externalAccountId: $connection->external_account_id,
                title: mb_substr(trim((string) ($vid['title'] ?? $vid['video_description'] ?? '')) ?: "TikTok Video {$id}", 0, 250),
                url: (string) ($vid['share_url'] ?? "https://www.tiktok.com/@/video/{$id}"),
                description: $vid['video_description'] ?? null,
                publishedAt: isset($vid['create_time']) && is_numeric($vid['create_time'])
                    ? CarbonImmutable::createFromTimestampUTC((int) $vid['create_time'])
                    : null,
                durationSec: isset($vid['duration']) ? (int) $vid['duration'] : null,
                format: 'short',
                isLiveStream: false,
                views: array_key_exists('view_count', $vid) && $vid['view_count'] !== null ? (int) $vid['view_count'] : null,
                likes: array_key_exists('like_count', $vid) && $vid['like_count'] !== null ? (int) $vid['like_count'] : null,
                comments: array_key_exists('comment_count', $vid) && $vid['comment_count'] !== null ? (int) $vid['comment_count'] : null,
                sourceMode: 'tiktok_display',
                discoveryMetadata: [
                    'metric_semantics' => 'tiktok_video_views',
                    'shares'           => array_key_exists('share_count', $vid) && $vid['share_count'] !== null ? (int) $vid['share_count'] : null,
                ]
            );
        }

        $hasMore = (bool) ($data['has_more'] ?? false);
        $cursor = isset($data['cursor']) ? (string) $data['cursor'] : null;

        return [
            'account'           => null,
            'items'             => $items,
            'next_page_token'   => $hasMore ? $cursor : null,
            'has_more'          => $hasMore,
            'coverage'          => $hasMore ? 'partial_chunked' : 'full_tiktok_api',
            'source_mode'       => 'tiktok_display',
            'quota_units_spent' => 0,
        ];
    }

    public function fetchContentMetrics(PlatformConnection $connection, array $externalIds): array
    {
        return ['items' => [], 'missing_ids' => [], 'source_mode' => 'tiktok_display', 'quota_units_spent' => 0];
    }

    public function syncConnection(PlatformConnection $connection, int $maxPages = 2): int
    {
        if (!config('intelligence.platforms.tiktok_enabled')) {
            return 0;
        }

        // Tolerate optional stats failure gracefully without aborting video.list ingestion
        try {
            $this->discoverAccount($connection, $connection->external_account_id);
        } catch (\Throwable) {
        }

        return $this->syncPaginatedPages(
            $connection,
            $this->recorder,
            'tiktok_display',
            $maxPages,
            function (NormalizedContentDTO $dto, array $metrics): array {
                $metrics['shares'] = $dto->discoveryMetadata['shares'] ?? null;

                return $metrics;
            }
        );
    }
}
