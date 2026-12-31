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
 * Meta Instagram Graph API Adapter (Phase 7).
 * Supports Business/Creator IG accounts linked to a Facebook Page via OAuth.
 */
class MetaInstagramAdapter implements PlatformAdapterInterface
{
    use SyncsPaginatedCatalog;

    public function __construct(protected ContentSnapshotRecorder $recorder)
    {
    }

    public function platform(): string
    {
        return 'instagram';
    }

    public function capabilities(): array
    {
        return [
            'paginated_backfill' => true,
            'duration'           => false,
            'views'              => true,
            'unique_reach'       => true,
            'likes'              => true,
            'comments'           => true,
            'shares'             => true,
            'saves'              => true,
        ];
    }

    public function discoverAccount(PlatformConnection $connection, string $identifier): NormalizedAccountDTO
    {
        $token = (string) $connection->access_token;
        if ($token === '') {
            throw new RuntimeException('Instagram OAuth token is required.', 401);
        }

        $res = Http::timeout(8)->get("https://graph.facebook.com/v21.0/{$identifier}", [
            'fields'       => 'id,username,name,followers_count,media_count',
            'access_token' => $token,
        ]);

        if (!$res->successful() || empty($res->json('id'))) {
            throw new RuntimeException('Unable to fetch Instagram Business account.', $res->status() ?: 422);
        }

        return new NormalizedAccountDTO(
            platform: 'instagram',
            externalAccountId: (string) $res->json('id'),
            accountHandle: $res->json('username') ? '@' . ltrim((string) $res->json('username'), '@') : null,
            accountName: $res->json('name') ?? $res->json('username'),
            accountType: 'business_creator',
            timezone: null,
            sourceMode: 'instagram_graph',
            metadata: [
                'followers_count' => $res->json('followers_count'),
            ]
        );
    }

    public function fetchContentPage(PlatformConnection $connection, ?string $pageToken = null, int $maxResults = 25): array
    {
        $token = (string) $connection->access_token;
        if ($token === '') {
            throw new RuntimeException('Instagram OAuth token is missing.', 401);
        }

        $query = [
            'fields'       => 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count',
            'limit'        => max(1, min(50, $maxResults)),
            'access_token' => $token,
        ];
        if ($pageToken) {
            $query['after'] = $pageToken;
        }

        $res = Http::timeout(8)->get("https://graph.facebook.com/v21.0/{$connection->external_account_id}/media", $query);
        if (!$res->successful()) {
            throw new RuntimeException('Instagram media fetch failed (HTTP ' . $res->status() . ').', $res->status());
        }

        $items = [];
        foreach ($res->json('data') ?? [] as $media) {
            $id = trim((string) ($media['id'] ?? ''));
            if ($id === '') {
                continue;
            }
            $insights = $this->fetchMediaInsights($id, $token);
            $format = $this->mapFormat((string) ($media['media_type'] ?? ''), (string) ($media['media_product_type'] ?? ''));

            $items[] = new NormalizedContentDTO(
                platform: 'instagram',
                externalId: $id,
                externalAccountId: $connection->external_account_id,
                title: mb_substr(trim((string) ($media['caption'] ?? '')) ?: "Instagram Post {$id}", 0, 250),
                url: (string) ($media['permalink'] ?? "https://www.instagram.com/p/{$id}/"),
                description: $media['caption'] ?? null,
                publishedAt: !empty($media['timestamp']) ? CarbonImmutable::parse($media['timestamp'])->utc() : null,
                durationSec: null,
                format: $format,
                isLiveStream: false,
                views: $insights['views'],
                likes: isset($media['like_count']) ? (int) $media['like_count'] : null,
                comments: isset($media['comments_count']) ? (int) $media['comments_count'] : null,
                sourceMode: 'instagram_graph',
                discoveryMetadata: [
                    'metric_semantics' => 'ig_views_and_reach',
                    'unique_reach'     => $insights['reach'],
                    'shares'           => $insights['shares'],
                    'saves'            => $insights['saved'],
                ]
            );
        }

        $nextAfter = $res->json('paging.cursors.after');
        $hasMore = is_string($nextAfter) && $nextAfter !== '' && !empty($res->json('paging.next'));

        return [
            'account'           => null,
            'items'             => $items,
            'next_page_token'   => $hasMore ? $nextAfter : null,
            'has_more'          => $hasMore,
            'coverage'          => $hasMore ? 'partial_chunked' : 'full_graph_api',
            'source_mode'       => 'instagram_graph',
            'quota_units_spent' => 0,
        ];
    }

    public function fetchContentMetrics(PlatformConnection $connection, array $externalIds): array
    {
        return [
            'items'             => [],
            'missing_ids'       => [],
            'source_mode'       => 'instagram_graph',
            'quota_units_spent' => 0,
        ];
    }

    public function syncConnection(PlatformConnection $connection, int $maxPages = 2): int
    {
        if (!config('intelligence.platforms.instagram_enabled')) {
            return 0;
        }

        return $this->syncPaginatedPages(
            $connection,
            $this->recorder,
            'instagram_graph',
            $maxPages,
            function (NormalizedContentDTO $dto, array $metrics): array {
                $metrics['unique_reach'] = $dto->discoveryMetadata['unique_reach'] ?? null;
                $metrics['shares'] = $dto->discoveryMetadata['shares'] ?? null;
                $metrics['saves'] = $dto->discoveryMetadata['saves'] ?? null;

                return $metrics;
            }
        );
    }

    private function mapFormat(string $mediaType, string $productType): string
    {
        $type = strtoupper($mediaType);
        $prod = strtoupper($productType);

        if ($prod === 'REELS' || $type === 'VIDEO') {
            return 'reel';
        }
        if ($type === 'CAROUSEL_ALBUM') {
            return 'carousel';
        }
        if ($type === 'IMAGE') {
            return 'static';
        }

        return 'unknown';
    }

    /**
     * @return array{views: ?int, reach: ?int, shares: ?int, saved: ?int}
     */
    private function fetchMediaInsights(string $mediaId, string $token): array
    {
        $out = ['views' => null, 'reach' => null, 'shares' => null, 'saved' => null];
        try {
            $res = Http::timeout(6)->get("https://graph.facebook.com/v21.0/{$mediaId}/insights", [
                'metric'       => 'views,reach,shares,saved',
                'access_token' => $token,
            ]);
            if (!$res->successful()) {
                return $out;
            }
            foreach ($res->json('data') ?? [] as $row) {
                $name = (string) ($row['name'] ?? '');
                $val = $row['values'][0]['value'] ?? null;
                if (array_key_exists($name, $out) && is_numeric($val)) {
                    $out[$name] = (int) $val;
                }
            }
        } catch (\Throwable) {
        }

        return $out;
    }
}
