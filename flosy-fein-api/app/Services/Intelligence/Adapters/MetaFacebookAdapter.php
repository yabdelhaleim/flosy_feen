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
use InvalidArgumentException;
use RuntimeException;

/**
 * Meta Facebook Pages Graph API Adapter (Phase 7).
 * Enforces post_media_view & post_total_media_view_unique (Nov 2025 replacement);
 * explicitly rejects deprecated post_impressions / post_impressions_unique metrics.
 */
class MetaFacebookAdapter implements PlatformAdapterInterface
{
    use SyncsPaginatedCatalog;
    public const ALLOWED_INSIGHT_METRICS = [
        'post_media_view',
        'post_total_media_view_unique',
    ];

    public const DEPRECATED_METRICS = [
        'post_impressions',
        'post_impressions_unique',
    ];

    public function __construct(protected ContentSnapshotRecorder $recorder)
    {
    }

    public function platform(): string
    {
        return 'facebook';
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
        ];
    }

    /**
     * Guard against deprecated post_impressions metrics anywhere in Facebook Graph requests.
     */
    public function assertValidInsightMetrics(string $metricList): void
    {
        foreach (explode(',', $metricList) as $metric) {
            $m = trim($metric);
            if (in_array($m, self::DEPRECATED_METRICS, true)) {
                throw new InvalidArgumentException("Deprecated Facebook Graph metric '{$m}' is prohibited; use post_media_view instead.");
            }
        }
    }

    public function discoverAccount(PlatformConnection $connection, string $identifier): NormalizedAccountDTO
    {
        $token = (string) $connection->access_token;
        if ($token === '') {
            throw new RuntimeException('Facebook Page OAuth token is required.', 401);
        }

        $res = Http::timeout(8)->get("https://graph.facebook.com/v21.0/{$identifier}", [
            'fields'       => 'id,name,username,fan_count',
            'access_token' => $token,
        ]);

        if (!$res->successful() || empty($res->json('id'))) {
            throw new RuntimeException('Unable to fetch Facebook Page.', $res->status() ?: 422);
        }

        return new NormalizedAccountDTO(
            platform: 'facebook',
            externalAccountId: (string) $res->json('id'),
            accountHandle: $res->json('username') ? '@' . ltrim((string) $res->json('username'), '@') : null,
            accountName: $res->json('name'),
            accountType: 'page',
            timezone: null,
            sourceMode: 'facebook_graph',
            metadata: ['fan_count' => $res->json('fan_count')]
        );
    }

    public function fetchContentPage(PlatformConnection $connection, ?string $pageToken = null, int $maxResults = 25): array
    {
        $token = (string) $connection->access_token;
        if ($token === '') {
            throw new RuntimeException('Facebook Page OAuth token is missing.', 401);
        }

        $metricsParam = implode(',', self::ALLOWED_INSIGHT_METRICS);
        $this->assertValidInsightMetrics($metricsParam);

        $query = [
            'fields'       => 'id,message,permalink_url,created_time,shares,likes.summary(true),comments.summary(true),attachments{type}',
            'limit'        => max(1, min(50, $maxResults)),
            'access_token' => $token,
        ];
        if ($pageToken) {
            $query['after'] = $pageToken;
        }

        $res = Http::timeout(8)->get("https://graph.facebook.com/v21.0/{$connection->external_account_id}/posts", $query);
        if (!$res->successful()) {
            throw new RuntimeException('Facebook Page posts fetch failed (HTTP ' . $res->status() . ').', $res->status());
        }

        $items = [];
        foreach ($res->json('data') ?? [] as $post) {
            $id = trim((string) ($post['id'] ?? ''));
            if ($id === '') {
                continue;
            }

            $insights = $this->fetchPostMediaViewInsights($id, $token, $metricsParam);
            $attType = strtolower((string) ($post['attachments']['data'][0]['type'] ?? ''));
            $format = str_contains($attType, 'video') ? 'video' : ($attType === 'photo' ? 'static' : 'unknown');

            $items[] = new NormalizedContentDTO(
                platform: 'facebook',
                externalId: $id,
                externalAccountId: $connection->external_account_id,
                title: mb_substr(trim((string) ($post['message'] ?? '')) ?: "Facebook Post {$id}", 0, 250),
                url: (string) ($post['permalink_url'] ?? "https://www.facebook.com/{$id}"),
                description: $post['message'] ?? null,
                publishedAt: !empty($post['created_time']) ? CarbonImmutable::parse($post['created_time'])->utc() : null,
                durationSec: null,
                format: $format,
                isLiveStream: false,
                views: $insights['post_media_view'],
                likes: isset($post['likes']['summary']['total_count']) ? (int) $post['likes']['summary']['total_count'] : null,
                comments: isset($post['comments']['summary']['total_count']) ? (int) $post['comments']['summary']['total_count'] : null,
                sourceMode: 'facebook_graph',
                discoveryMetadata: [
                    'metric_semantics' => 'fb_post_media_view',
                    'unique_reach'     => $insights['post_total_media_view_unique'],
                    'shares'           => isset($post['shares']['count']) ? (int) $post['shares']['count'] : null,
                ]
            );
        }

        return [
            'account'           => null,
            'items'             => $items,
            'next_page_token'   => $res->json('paging.cursors.after'),
            'has_more'          => !empty($res->json('paging.next')),
            'coverage'          => !empty($res->json('paging.next')) ? 'partial_chunked' : 'full_graph_api',
            'source_mode'       => 'facebook_graph',
            'quota_units_spent' => 0,
        ];
    }

    public function fetchContentMetrics(PlatformConnection $connection, array $externalIds): array
    {
        return ['items' => [], 'missing_ids' => [], 'source_mode' => 'facebook_graph', 'quota_units_spent' => 0];
    }

    public function syncConnection(PlatformConnection $connection, int $maxPages = 2): int
    {
        if (!config('intelligence.platforms.facebook_enabled')) {
            return 0;
        }

        return $this->syncPaginatedPages(
            $connection,
            $this->recorder,
            'facebook_graph',
            $maxPages,
            function (NormalizedContentDTO $dto, array $metrics): array {
                $metrics['unique_reach'] = $dto->discoveryMetadata['unique_reach'] ?? null;
                $metrics['shares'] = $dto->discoveryMetadata['shares'] ?? null;

                return $metrics;
            }
        );
    }

    /**
     * @return array{post_media_view: ?int, post_total_media_view_unique: ?int}
     */
    private function fetchPostMediaViewInsights(string $postId, string $token, string $metricsParam): array
    {
        $this->assertValidInsightMetrics($metricsParam);
        $out = ['post_media_view' => null, 'post_total_media_view_unique' => null];

        try {
            $res = Http::timeout(6)->get("https://graph.facebook.com/v21.0/{$postId}/insights", [
                'metric'       => $metricsParam,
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
