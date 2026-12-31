<?php

namespace App\Services\Intelligence\Adapters;

use App\Models\PlatformConnection;
use App\Services\Intelligence\Contracts\PlatformAdapterInterface;
use App\Services\Intelligence\DTOs\NormalizedAccountDTO;
use App\Services\Intelligence\DTOs\NormalizedContentDTO;
use App\Services\Intelligence\YouTubeQuotaGuard;
use Carbon\CarbonImmutable;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use RuntimeException;

class YouTubePublicAdapter implements PlatformAdapterInterface
{
    public const SHORTS_3MIN_ROLLOUT_UTC = '2024-10-15T00:00:00Z';

    private const ALLOWED_YOUTUBE_HOSTS = [
        'youtube.com',
        'www.youtube.com',
        'm.youtube.com',
        'www.googleapis.com',
    ];

    public function __construct(protected YouTubeQuotaGuard $quotaGuard)
    {
    }

    public function platform(): string
    {
        return 'youtube';
    }

    /**
     * @return array<string, bool>
     */
    public function capabilities(): array
    {
        return [
            'paginated_backfill' => true,
            'duration'           => true,
            'views'              => true,
            'likes'              => true,
            'comments'           => true,
            'impressions'        => false,
            'ctr'                => false,
            'retention'          => false,
        ];
    }

    /**
     * Strict SSRF validation for all outgoing external URLs and redirect targets.
     */
    public function assertSafeExternalUrl(string $url, bool $requireYouTubeHost = true): void
    {
        $url = trim($url);
        if (!filter_var($url, FILTER_VALIDATE_URL)) {
            throw new InvalidArgumentException('Invalid external URL format.');
        }

        $parts = parse_url($url);
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if (!in_array($scheme, ['http', 'https'], true)) {
            throw new InvalidArgumentException('Only HTTP/HTTPS schemes are permitted.');
        }

        $host = strtolower(trim((string) ($parts['host'] ?? ''), '[]'));
        if ($host === '' || $host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
            throw new InvalidArgumentException("Blocked prohibited host: {$host}");
        }

        // Block IP literals in loopback, private, link-local (including 169.254.169.254), or reserved ranges.
        if (filter_var($host, FILTER_VALIDATE_IP) !== false) {
            if (!$this->isPublicRoutableIp($host)) {
                throw new InvalidArgumentException("Blocked private/reserved IP address: {$host}");
            }
            if ($requireYouTubeHost) {
                throw new InvalidArgumentException('Direct IP addresses are not permitted for YouTube endpoints.');
            }
        }

        if ($requireYouTubeHost && !in_array($host, self::ALLOWED_YOUTUBE_HOSTS, true)) {
            throw new InvalidArgumentException("Host not allowlisted for YouTube adapter: {$host}");
        }

        // Check resolved A/AAAA records when resolvable (fail if any resolved IP is private/reserved).
        if (!app()->runningUnitTests() && filter_var($host, FILTER_VALIDATE_IP) === false) {
            $ips = @gethostbynamel($host);
            if (is_array($ips)) {
                foreach ($ips as $ip) {
                    if (!$this->isPublicRoutableIp($ip)) {
                        throw new InvalidArgumentException("DNS resolved to blocked private/reserved IP: {$ip}");
                    }
                }
            }
        }
    }

    public function parseSafeChannelIdentifier(string $input): array
    {
        $input = trim($input);

        if (preg_match('/^UC[a-zA-Z0-9_-]{20,24}$/', $input)) {
            return ['type' => 'id', 'value' => $input];
        }

        if (preg_match('/^@[a-zA-Z0-9_.-]{3,40}$/', $input)) {
            return ['type' => 'handle', 'value' => $input];
        }

        if (filter_var($input, FILTER_VALIDATE_URL)) {
            $this->assertSafeExternalUrl($input, true);
            $parts = parse_url($input);
            $path = (string) ($parts['path'] ?? '');
            if (preg_match('#^/channel/(UC[a-zA-Z0-9_-]{20,24})#', $path, $m)) {
                return ['type' => 'id', 'value' => $m[1]];
            }
            if (preg_match('#^/(@[a-zA-Z0-9_.-]{3,40})#', $path, $m)) {
                return ['type' => 'handle', 'value' => $m[1]];
            }
        }

        throw new InvalidArgumentException('Invalid YouTube channel identifier or URL.');
    }

    public function discoverAccount(PlatformConnection $connection, string $identifier): NormalizedAccountDTO
    {
        $parsed = $this->parseSafeChannelIdentifier($identifier);
        $scope = $this->quotaGuard->resolveCredentialScope($connection);

        if ($scope['api_key'] !== null) {
            $query = ['part' => 'snippet,statistics,contentDetails', 'key' => $scope['api_key']];
            if ($parsed['type'] === 'id') {
                $query['id'] = $parsed['value'];
            } else {
                $query['forHandle'] = ltrim($parsed['value'], '@');
            }

            $response = $this->sendGet('https://www.googleapis.com/youtube/v3/channels', $query, $scope, $connection, 1);
            $channel = $response->json('items.0');
            if (!$channel) {
                throw new RuntimeException('YouTube channel not found.', 404);
            }

            return new NormalizedAccountDTO(
                platform: 'youtube',
                externalAccountId: (string) $channel['id'],
                accountHandle: $channel['snippet']['customUrl'] ?? ($parsed['type'] === 'handle' ? $parsed['value'] : null),
                accountName: $channel['snippet']['title'] ?? null,
                accountType: 'channel',
                timezone: null,
                sourceMode: 'youtube_data_v3',
                metadata: [
                    'uploads_playlist_id' => $channel['contentDetails']['relatedPlaylists']['uploads'] ?? null,
                    'subscribers'         => isset($channel['statistics']['subscriberCount']) ? (int) $channel['statistics']['subscriberCount'] : null,
                ]
            );
        }

        // RSS discovery fallback (without Data API key)
        $channelId = $parsed['type'] === 'id'
            ? $parsed['value']
            : $this->resolveChannelIdSafelyFromPublicPage($parsed['value']);

        if (!$channelId) {
            throw new RuntimeException('Unable to resolve YouTube channel ID without API key.', 404);
        }

        $rssUrl = "https://www.youtube.com/feeds/videos.xml?channel_id={$channelId}";
        $this->assertSafeExternalUrl($rssUrl, true);
        $rssResponse = $this->sendRawGet($rssUrl, allowRedirects: false);
        $this->throwIfHttpFailed($rssResponse, 'rss', $scope, $connection);

        $xml = @simplexml_load_string($rssResponse->body());
        if (!$xml) {
            throw new RuntimeException('Malformed YouTube RSS feed payload.');
        }

        return new NormalizedAccountDTO(
            platform: 'youtube',
            externalAccountId: $channelId,
            accountHandle: $parsed['type'] === 'handle' ? $parsed['value'] : null,
            accountName: trim((string) ($xml->title ?? '')) ?: null,
            accountType: 'channel',
            timezone: null,
            sourceMode: 'youtube_rss',
            metadata: ['uploads_playlist_id' => null]
        );
    }

    public function fetchContentPage(PlatformConnection $connection, ?string $pageToken = null, int $maxResults = 50): array
    {
        $maxResults = max(1, min(50, $maxResults));
        $scope = $this->quotaGuard->resolveCredentialScope($connection);

        if ($scope['api_key'] === null) {
            return $this->fetchRssFeed($connection, $scope);
        }

        $quotaSpent = 0;
        $uploadsPlaylistId = $this->deriveUploadsPlaylistId($connection, $scope, $quotaSpent);

        $plQuery = [
            'part'       => 'snippet',
            'playlistId' => $uploadsPlaylistId,
            'maxResults' => $maxResults,
            'key'        => $scope['api_key'],
        ];
        if ($pageToken !== null && $pageToken !== '') {
            $plQuery['pageToken'] = $pageToken;
        }

        $plRes = $this->sendGet('https://www.googleapis.com/youtube/v3/playlistItems', $plQuery, $scope, $connection, 1);
        $quotaSpent += 1;

        $nextPageToken = $plRes->json('nextPageToken');
        $rawItems = $plRes->json('items') ?? [];
        $videoIds = [];
        foreach ($rawItems as $entry) {
            $vid = trim((string) ($entry['snippet']['resourceId']['videoId'] ?? ''));
            if ($vid !== '') {
                $videoIds[] = $vid;
            }
        }
        $videoIds = array_values(array_unique($videoIds));

        $items = [];
        if (!empty($videoIds)) {
            $metricsResult = $this->fetchContentMetrics($connection, array_slice($videoIds, 0, 50));
            $items = array_values($metricsResult['items']);
            $quotaSpent += $metricsResult['quota_units_spent'];
        }

        $hasMore = is_string($nextPageToken) && $nextPageToken !== '';

        return [
            'account'           => null,
            'items'             => $items,
            'next_page_token'   => $hasMore ? $nextPageToken : null,
            'has_more'          => $hasMore,
            'coverage'          => $hasMore ? 'partial_chunked' : 'full_api_v3',
            'source_mode'       => 'youtube_data_v3',
            'quota_units_spent' => $quotaSpent,
        ];
    }

    public function fetchContentMetrics(PlatformConnection $connection, array $externalIds): array
    {
        $externalIds = array_values(array_unique(array_filter(array_map('trim', $externalIds))));
        if (empty($externalIds)) {
            return [
                'items'             => [],
                'missing_ids'       => [],
                'source_mode'       => 'youtube_data_v3',
                'quota_units_spent' => 0,
            ];
        }

        if (count($externalIds) > 50) {
            throw new InvalidArgumentException('YouTube videos.list batch size cannot exceed 50 IDs per request.');
        }

        $scope = $this->quotaGuard->resolveCredentialScope($connection);
        if ($scope['api_key'] === null) {
            throw new RuntimeException('Cannot call batched videos.list without a YouTube Data API v3 key.', 422);
        }

        $res = $this->sendGet('https://www.googleapis.com/youtube/v3/videos', [
            'part' => 'snippet,contentDetails,statistics,liveStreamingDetails',
            'id'   => implode(',', $externalIds),
            'key'  => $scope['api_key'],
        ], $scope, $connection, 1);

        $returned = [];
        foreach ($res->json('items') ?? [] as $video) {
            // Do not fall back to $connection->external_account_id in batched videos.list because server-key batches may span channels.
            $dto = $this->mapApiVideoToDto($video, null);
            if ($dto !== null) {
                $returned[$dto->externalId] = $dto;
            }
        }

        $missing = array_values(array_diff($externalIds, array_keys($returned)));

        return [
            'items'             => $returned,
            'missing_ids'       => $missing,
            'source_mode'       => 'youtube_data_v3',
            'quota_units_spent' => 1,
        ];
    }

    /**
     * Conservative unknown-safe classification without relying on fragile URL probes or guessing <=180s items.
     *
     * @return array{format: string, is_live_stream: bool}
     */
    public function classifyFormat(
        ?int $durationSec,
        ?CarbonImmutable $publishedAt,
        bool $hasLiveStreamingDetails,
        ?string $authoritativeContentType = null
    ): array {
        if ($hasLiveStreamingDetails || $authoritativeContentType === 'LIVE_STREAM') {
            return ['format' => 'live', 'is_live_stream' => true];
        }

        if ($authoritativeContentType === 'SHORTS') {
            return ['format' => 'short', 'is_live_stream' => false];
        }

        if ($authoritativeContentType === 'VIDEO_ON_DEMAND') {
            return ['format' => 'long', 'is_live_stream' => false];
        }

        if ($durationSec === null) {
            return ['format' => 'unknown', 'is_live_stream' => false];
        }

        if ($durationSec > 180) {
            return ['format' => 'long', 'is_live_stream' => false];
        }

        // Before Oct 15, 2024 rollout, YouTube Shorts max duration was 60s -> 61..180s is deterministically long.
        if (
            $publishedAt !== null
            && $publishedAt->lt(CarbonImmutable::parse(self::SHORTS_3MIN_ROLLOUT_UTC))
            && $durationSec > 60
        ) {
            return ['format' => 'long', 'is_live_stream' => false];
        }

        // Videos <=180s without authoritative aspect-ratio/creatorContentType remain explicitly unknown.
        return ['format' => 'unknown', 'is_live_stream' => false];
    }

    public function parseIsoDurationSeconds(?string $iso): ?int
    {
        if ($iso === null || trim($iso) === '') {
            return null;
        }

        if (preg_match('/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/', trim($iso), $m)) {
            $h = (int) ($m[1] ?? 0);
            $min = (int) ($m[2] ?? 0);
            $s = (int) ($m[3] ?? 0);

            return ($h * 3600) + ($min * 60) + $s;
        }

        return null;
    }

    private function mapApiVideoToDto(array $video, ?string $fallbackAccountId): ?NormalizedContentDTO
    {
        $id = trim((string) ($video['id'] ?? ''));
        $title = trim((string) ($video['snippet']['title'] ?? ''));
        if ($id === '' || $title === '') {
            return null;
        }

        $publishedRaw = $video['snippet']['publishedAt'] ?? null;
        $publishedAt = $publishedRaw ? CarbonImmutable::parse($publishedRaw)->utc() : null;
        $durationSec = $this->parseIsoDurationSeconds($video['contentDetails']['duration'] ?? null);
        $hasLiveDetails = isset($video['liveStreamingDetails']) && is_array($video['liveStreamingDetails']);
        $classification = $this->classifyFormat($durationSec, $publishedAt, $hasLiveDetails);

        $stats = $video['statistics'] ?? [];
        $views = array_key_exists('viewCount', $stats) ? (int) $stats['viewCount'] : null;
        $likes = array_key_exists('likeCount', $stats) ? (int) $stats['likeCount'] : null;
        $comments = array_key_exists('commentCount', $stats) ? (int) $stats['commentCount'] : null;
        $channelId = trim((string) ($video['snippet']['channelId'] ?? '')) ?: $fallbackAccountId;

        return new NormalizedContentDTO(
            platform: 'youtube',
            externalId: $id,
            externalAccountId: $channelId,
            title: $title,
            url: "https://www.youtube.com/watch?v={$id}",
            description: $video['snippet']['description'] ?? null,
            publishedAt: $publishedAt,
            durationSec: $durationSec,
            format: $classification['format'],
            isLiveStream: $classification['is_live_stream'],
            views: $views,
            likes: $likes,
            comments: $comments,
            sourceMode: 'youtube_data_v3',
            discoveryMetadata: array_filter([
                'channel_title'  => $video['snippet']['channelTitle'] ?? null,
                'is_live_stream' => $classification['is_live_stream'],
            ], fn ($v) => $v !== null)
        );
    }

    private function fetchRssFeed(PlatformConnection $connection, array $scope): array
    {
        $channelId = trim((string) $connection->external_account_id);
        if (!preg_match('/^UC[a-zA-Z0-9_-]{20,24}$/', $channelId)) {
            throw new InvalidArgumentException('YouTube RSS fallback requires a UC channel ID.');
        }

        $rssUrl = "https://www.youtube.com/feeds/videos.xml?channel_id={$channelId}";
        $this->assertSafeExternalUrl($rssUrl, true);

        $res = $this->sendRawGet($rssUrl, allowRedirects: false);
        $this->throwIfHttpFailed($res, 'rss', $scope, $connection);

        $xml = @simplexml_load_string($res->body());
        if (!$xml) {
            throw new RuntimeException('Malformed YouTube RSS XML payload.');
        }

        $items = [];
        $count = 0;
        foreach ($xml->entry ?? [] as $entry) {
            if ($count >= 15) {
                break;
            }
            $ytNs = $entry->children('http://www.youtube.com/xml/schemas/2015');
            $mediaNs = $entry->children('http://search.yahoo.com/mrss/');
            $vid = trim((string) ($ytNs->videoId ?? ''));
            $title = trim((string) ($entry->title ?? ''));
            if ($vid === '' || $title === '') {
                continue;
            }

            $stats = $mediaNs->group->community->statistics ?? null;
            $views = ($stats && isset($stats->attributes()['views'])) ? (int) $stats->attributes()['views'] : null;
            $pubRaw = trim((string) ($entry->published ?? ''));

            $items[] = new NormalizedContentDTO(
                platform: 'youtube',
                externalId: $vid,
                externalAccountId: $channelId,
                title: $title,
                url: "https://www.youtube.com/watch?v={$vid}",
                description: null,
                publishedAt: $pubRaw !== '' ? CarbonImmutable::parse($pubRaw)->utc() : null,
                durationSec: null,
                format: 'unknown',
                isLiveStream: false,
                views: $views,
                likes: null,
                comments: null,
                sourceMode: 'youtube_rss',
                discoveryMetadata: [
                    'rss_limited' => true,
                ]
            );
            $count++;
        }

        return [
            'account'           => null,
            'items'             => $items,
            'next_page_token'   => null,
            'has_more'          => false,
            'coverage'          => 'partial_rss_15',
            'source_mode'       => 'youtube_rss',
            'quota_units_spent' => 0,
        ];
    }

    private function deriveUploadsPlaylistId(PlatformConnection $connection, array $scope, int &$quotaSpent): string
    {
        $channelId = trim((string) $connection->external_account_id);
        if (str_starts_with($channelId, 'UC') && strlen($channelId) > 2) {
            return 'UU' . substr($channelId, 2);
        }

        $res = $this->sendGet('https://www.googleapis.com/youtube/v3/channels', [
            'part' => 'contentDetails',
            'id'   => $channelId,
            'key'  => $scope['api_key'],
        ], $scope, $connection, 1);
        $quotaSpent += 1;

        $uploads = $res->json('items.0.contentDetails.relatedPlaylists.uploads');
        if (!is_string($uploads) || $uploads === '') {
            throw new RuntimeException('Unable to resolve uploads playlist for YouTube channel.', 404);
        }

        return $uploads;
    }

    private function resolveChannelIdSafelyFromPublicPage(string $handle): ?string
    {
        $url = 'https://www.youtube.com/' . ltrim($handle, '/');
        $currentUrl = $url;

        for ($hop = 0; $hop < 3; $hop++) {
            $this->assertSafeExternalUrl($currentUrl, true);
            $res = $this->sendRawGet($currentUrl, allowRedirects: false);

            if ($res->status() >= 300 && $res->status() < 400) {
                $location = $res->header('Location');
                if (!is_string($location) || trim($location) === '') {
                    return null;
                }
                if (str_starts_with($location, '/')) {
                    $location = 'https://www.youtube.com' . $location;
                }
                $this->assertSafeExternalUrl($location, true);
                $currentUrl = $location;
                continue;
            }

            if ($res->successful() && preg_match('/"externalId":"(UC[a-zA-Z0-9_-]{20,24})"/', $res->body(), $m)) {
                return $m[1];
            }

            return null;
        }

        return null;
    }

    private function sendGet(string $url, array $query, array $scope, PlatformConnection $connection, int $units): Response
    {
        $this->assertSafeExternalUrl($url, true);

        if (!$this->quotaGuard->canSpend($scope, $units, $connection)) {
            throw new RuntimeException('YouTube API quota cooldown or soft budget reached.', 429);
        }

        try {
            $response = Http::timeout(8)
                ->withOptions(['allow_redirects' => false])
                ->get($url, $query);
        } catch (ConnectionException $e) {
            // Do not pass raw ConnectionException as previous or forward unredacted URLs containing ?key=...
            throw new RuntimeException('Transient YouTube API connection failure: ' . $this->sanitizeErrorMessage($e->getMessage()), 503);
        }

        if ($response->successful()) {
            $this->quotaGuard->recordSpent($scope, $units);

            return $response;
        }

        $this->throwIfHttpFailed($response, 'api', $scope, $connection);

        return $response;
    }

    private function sendRawGet(string $url, bool $allowRedirects = false): Response
    {
        try {
            return Http::timeout(8)
                ->withHeaders(['User-Agent' => 'VANTA-Intelligence/2.0'])
                ->withOptions(['allow_redirects' => $allowRedirects])
                ->get($url);
        } catch (ConnectionException $e) {
            throw new RuntimeException('Transient connection error fetching public feed: ' . $this->sanitizeErrorMessage($e->getMessage()), 503);
        }
    }

    private function throwIfHttpFailed(Response $response, string $mode, array $scope, PlatformConnection $connection): void
    {
        if ($response->successful() || ($response->status() >= 300 && $response->status() < 400)) {
            return;
        }

        $status = $response->status();
        $reason = (string) ($response->json('error.errors.0.reason') ?? '');

        if ($mode === 'api' && $status === 403 && in_array($reason, ['quotaExceeded', 'dailyLimitExceeded', 'userRateLimitExceeded'], true)) {
            $this->quotaGuard->tripQuotaCooldown($scope, $connection);
            throw new RuntimeException("YouTube quotaExceeded ({$reason})", 403);
        }

        if ($status === 404) {
            throw new RuntimeException('YouTube resource not found (404).', 404);
        }

        if ($status === 429 || $status >= 500) {
            throw new RuntimeException("Transient YouTube HTTP error ({$status}).", $status);
        }

        throw new RuntimeException("YouTube request failed with HTTP {$status}.", $status ?: 500);
    }

    public function sanitizeErrorMessage(string $message): string
    {
        $sanitized = preg_replace('/([?&](?:key|api_key|access_token|refresh_token|token|secret)=)[^&\s"\')]+/i', '$1[REDACTED]', $message) ?? $message;
        $sanitized = preg_replace('#(https?://[^\s"\'?)]+)\?[^\s"\')]+#i', '$1?[REDACTED]', $sanitized) ?? $sanitized;

        return trim($sanitized);
    }

    private function isPublicRoutableIp(string $ip): bool
    {
        return filter_var(
            $ip,
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
        ) !== false;
    }
}
