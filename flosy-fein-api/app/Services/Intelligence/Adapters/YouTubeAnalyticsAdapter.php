<?php

namespace App\Services\Intelligence\Adapters;

use App\Models\ContentItem;
use App\Models\PlatformConnection;
use App\Services\Intelligence\ContentSnapshotRecorder;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * YouTube OAuth 2.0, Analytics v2 & Reporting API Adapter (Phase 6).
 * Enforces 48-72h analytics settlement latency, preserves UNSPECIFIED as 'unknown',
 * and writes isolated youtube_analytics_v2 / youtube_reporting_a1 snapshots.
 */
class YouTubeAnalyticsAdapter
{
    public const REPORT_TYPE_REACH_BASIC = 'channel_reach_basic_a1';

    public function __construct(
        protected ContentSnapshotRecorder $recorder,
        protected YouTubePublicAdapter $publicAdapter
    ) {
    }

    /**
     * Refresh expired OAuth access token safely using encrypted refresh_token.
     */
    public function ensureValidAccessToken(PlatformConnection $connection, ?CarbonInterface $nowUtc = null): string
    {
        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');

        if (
            !empty($connection->access_token)
            && ($connection->token_expires_at === null || $connection->token_expires_at->utc()->gt($now->copy()->addMinutes(2)))
        ) {
            return (string) $connection->access_token;
        }

        if (empty($connection->refresh_token)) {
            throw new RuntimeException('YouTube OAuth refresh token missing; reconnection required.', 401);
        }

        $clientId = (string) config('services.google.client_id', '');
        $clientSecret = (string) config('services.google.client_secret', '');

        try {
            $res = Http::timeout(8)->asForm()->post('https://oauth2.googleapis.com/token', [
                'client_id'     => $clientId,
                'client_secret' => $clientSecret,
                'refresh_token' => $connection->refresh_token,
                'grant_type'    => 'refresh_token',
            ]);
        } catch (ConnectionException $e) {
            throw new RuntimeException('OAuth token refresh connection error: ' . $this->publicAdapter->sanitizeErrorMessage($e->getMessage()), 503);
        }

        if (!$res->successful()) {
            $connection->update(['last_sync_error' => 'OAuth refresh failed (HTTP ' . $res->status() . ')']);
            throw new RuntimeException('Failed to refresh YouTube OAuth token.', 401);
        }

        $accessToken = (string) ($res->json('access_token') ?? '');
        $expiresIn = max(60, (int) ($res->json('expires_in') ?? 3600));
        if ($accessToken === '') {
            throw new RuntimeException('Google OAuth token response missing access_token.', 502);
        }

        $connection->update([
            'access_token'     => $accessToken,
            'token_expires_at' => $now->copy()->addSeconds($expiresIn),
            'last_sync_error'  => null,
        ]);

        return $accessToken;
    }

    /**
     * Fetch authenticated owner channel identity via YouTube Data API v3 channels?mine=true.
     *
     * @return array{external_account_id: string, account_handle: ?string, account_name: ?string}
     */
    public function fetchOwnedChannelProfile(string $accessToken): array
    {
        $res = Http::timeout(8)
            ->withToken($accessToken)
            ->get('https://www.googleapis.com/youtube/v3/channels', [
                'part' => 'snippet,contentDetails',
                'mine' => 'true',
            ]);

        if (!$res->successful() || empty($res->json('items.0.id'))) {
            throw new RuntimeException('Unable to verify owned YouTube channel from OAuth token.', 422);
        }

        $ch = $res->json('items.0');

        return [
            'external_account_id' => (string) $ch['id'],
            'account_handle'      => $ch['snippet']['customUrl'] ?? null,
            'account_name'        => $ch['snippet']['title'] ?? null,
        ];
    }

    /**
     * Query YouTube Analytics v2 reports respecting the 72h settlement delay window.
     * Classifies shorts/long/live via creatorContentType (preserving UNSPECIFIED as 'unknown')
     * and records isolated 'youtube_analytics_v2' observations.
     *
     * @return array{updated_items: int, settled_end_date: string}
     */
    public function syncAnalyticsMetrics(PlatformConnection $connection, ?CarbonInterface $nowUtc = null): array
    {
        if ($connection->status !== 'active' || $connection->auth_mode !== 'oauth') {
            return ['updated_items' => 0, 'settled_end_date' => ''];
        }

        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');
        $latencyHours = max(48, (int) config('intelligence.oauth.analytics_latency_hours', 72));
        $settledEnd = $now->copy()->subHours($latencyHours)->toDateString();
        $startDate = $now->copy()->subDays(90)->toDateString();

        $token = $this->ensureValidAccessToken($connection, $now);

        // 1. Query video + creatorContentType metrics
        $res = Http::timeout(10)
            ->withToken($token)
            ->get('https://youtubeanalytics.googleapis.com/v2/reports', [
                'ids'        => 'channel==MINE',
                'startDate'  => $startDate,
                'endDate'    => $settledEnd,
                'metrics'    => 'views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost',
                'dimensions' => 'video,creatorContentType',
                'sort'       => '-views',
                'maxResults' => 100,
            ]);

        if (!$res->successful()) {
            throw new RuntimeException('YouTube Analytics v2 query failed (HTTP ' . $res->status() . ').', $res->status());
        }

        $headers = collect($res->json('columnHeaders') ?? [])->pluck('name')->all();
        $rows = $res->json('rows') ?? [];

        // 2. Query ADVERTISING traffic views per video to flag/subtract paid ad spikes cleanly
        $adViewsByVideo = $this->fetchAdTrafficViews($token, $startDate, $settledEnd);

        $settledAt = Carbon::parse($settledEnd . ' 23:59:59', 'UTC');
        $updated = 0;

        foreach ($rows as $row) {
            $mapped = $this->mapAnalyticsRow($headers, $row);
            $videoId = trim((string) ($mapped['video'] ?? ''));
            if ($videoId === '') {
                continue;
            }

            $existingItem = ContentItem::where('user_id', $connection->user_id)
                ->where('platform', 'youtube')
                ->where('external_id', $videoId)
                ->first();

            $contentType = strtoupper(trim((string) ($mapped['creatorContentType'] ?? '')));
            $classified = $this->publicAdapter->classifyFormat(
                $existingItem?->duration_sec,
                $existingItem?->published_at?->toImmutable(),
                $contentType === 'LIVE_STREAM',
                in_array($contentType, ['SHORTS', 'VIDEO_ON_DEMAND', 'LIVE_STREAM'], true) ? $contentType : null
            );

            $title = $existingItem?->title_or_caption ?: "YouTube Video {$videoId}";
            $url = $existingItem?->url ?: "https://www.youtube.com/watch?v={$videoId}";

            $itemData = [
                'platform'            => 'youtube',
                'ownership_scope'     => 'owned',
                'discovery_source'    => 'youtube_analytics_v2',
                'external_account_id' => $connection->external_account_id,
                'format'              => $classified['format'],
                'external_id'         => $videoId,
                'url'                 => $url,
                'title_or_caption'    => $title,
            ];
            if ($existingItem?->published_at !== null) {
                $itemData['published_at'] = $existingItem->published_at->toIso8601String();
            }

            $views = isset($mapped['views']) ? (int) $mapped['views'] : null;
            $avd = isset($mapped['averageViewDuration']) ? round((float) $mapped['averageViewDuration'], 2) : null;
            $adViews = $adViewsByVideo[$videoId] ?? 0;

            $item = $this->recorder->recordObservation(
                $connection->user_id,
                $itemData,
                [
                    'source_mode'           => 'youtube_analytics_v2',
                    'metric_schema_version' => 'v2_analytics',
                    'views'                 => $views,
                    'avg_watch_sec'         => $avd,
                    'platform_extras_json'  => [
                        'creator_content_type'      => $contentType ?: 'UNSPECIFIED',
                        'estimated_minutes_watched' => isset($mapped['estimatedMinutesWatched']) ? (int) $mapped['estimatedMinutesWatched'] : null,
                        'subscribers_gained'        => isset($mapped['subscribersGained']) ? (int) $mapped['subscribersGained'] : null,
                        'subscribers_lost'          => isset($mapped['subscribersLost']) ? (int) $mapped['subscribersLost'] : null,
                        'advertising_views'         => $adViews,
                        'settled_end_date'          => $settledEnd,
                    ],
                ],
                $settledAt,
                $connection,
                recordPeriodic: true,
                verifiedOwnerConnection: true
            );

            // Authoritative OAuth creatorContentType can upgrade previously 'long'/'unknown' format cleanly
            if (in_array($classified['format'], ['short', 'long', 'live'], true) && $item->format !== $classified['format']) {
                $item->format = $classified['format'];
                $item->is_live_stream = $classified['is_live_stream'];
                $item->save();
            }

            $updated++;
        }

        return ['updated_items' => $updated, 'settled_end_date' => $settledEnd];
    }

    /**
     * Ingest Impressions & Thumbnail CTR from YouTube Reporting API (channel_reach_basic_a1 CSV).
     * Creates a reporting job if none exists for channel_reach_basic_a1 and parses the latest report.
     *
     * @return array{job_id: ?string, updated_items: int}
     */
    public function syncReachReportingCsv(PlatformConnection $connection, ?CarbonInterface $nowUtc = null): array
    {
        if ($connection->status !== 'active' || $connection->auth_mode !== 'oauth') {
            return ['job_id' => null, 'updated_items' => 0];
        }

        $now = $nowUtc ? Carbon::instance($nowUtc)->utc() : Carbon::now('UTC');
        $token = $this->ensureValidAccessToken($connection, $now);

        $jobsRes = Http::timeout(8)
            ->withToken($token)
            ->get('https://youtubereporting.googleapis.com/v1/jobs');

        $jobId = null;
        if ($jobsRes->successful()) {
            foreach ($jobsRes->json('jobs') ?? [] as $job) {
                if (($job['reportTypeId'] ?? '') === self::REPORT_TYPE_REACH_BASIC) {
                    $jobId = (string) ($job['id'] ?? '');
                    break;
                }
            }
        }

        if ($jobId === null || $jobId === '') {
            $createRes = Http::timeout(8)
                ->withToken($token)
                ->post('https://youtubereporting.googleapis.com/v1/jobs', [
                    'reportTypeId' => self::REPORT_TYPE_REACH_BASIC,
                    'name'         => 'VANTA Channel Reach Basic',
                ]);
            if ($createRes->successful()) {
                $jobId = (string) ($createRes->json('id') ?? '');
            }
        }

        if ($jobId === null || $jobId === '') {
            return ['job_id' => null, 'updated_items' => 0];
        }

        $reportsRes = Http::timeout(8)
            ->withToken($token)
            ->get("https://youtubereporting.googleapis.com/v1/jobs/{$jobId}/reports");

        if (!$reportsRes->successful()) {
            return ['job_id' => $jobId, 'updated_items' => 0];
        }

        $latestReport = $reportsRes->json('reports.0');
        $downloadUrl = $latestReport['downloadUrl'] ?? null;
        if (!is_string($downloadUrl) || !str_starts_with($downloadUrl, 'https://youtubereporting.googleapis.com/')) {
            return ['job_id' => $jobId, 'updated_items' => 0];
        }

        $csvRes = Http::timeout(12)->withToken($token)->get($downloadUrl);
        if (!$csvRes->successful()) {
            return ['job_id' => $jobId, 'updated_items' => 0];
        }

        $lines = preg_split('/\r\n|\r|\n/', trim($csvRes->body())) ?: [];
        if (count($lines) < 2) {
            return ['job_id' => $jobId, 'updated_items' => 0];
        }

        $csvHeaders = str_getcsv(array_shift($lines));
        $settledAt = $now->copy()->subHours(72)->endOfDay()->utc();
        $updated = 0;

        foreach ($lines as $line) {
            if (trim($line) === '') {
                continue;
            }
            $cols = str_getcsv($line);
            if (count($cols) !== count($csvHeaders)) {
                continue;
            }
            $row = array_combine($csvHeaders, $cols);
            $videoId = trim((string) ($row['video_id'] ?? ''));
            if ($videoId === '') {
                continue;
            }

            $impressions = isset($row['video_thumbnail_impressions']) && is_numeric($row['video_thumbnail_impressions'])
                ? (int) $row['video_thumbnail_impressions']
                : null;
            $rawCtr = isset($row['video_thumbnail_impressions_click_rate']) && is_numeric($row['video_thumbnail_impressions_click_rate'])
                ? (float) $row['video_thumbnail_impressions_click_rate']
                : null;
            $ctrPct = $rawCtr !== null ? ($rawCtr <= 1.0 ? round($rawCtr * 100.0, 3) : round($rawCtr, 3)) : null;

            $existingItem = ContentItem::where('user_id', $connection->user_id)
                ->where('platform', 'youtube')
                ->where('external_id', $videoId)
                ->first();

            $this->recorder->recordObservation(
                $connection->user_id,
                [
                    'platform'            => 'youtube',
                    'ownership_scope'     => 'owned',
                    'discovery_source'    => 'youtube_reporting_a1',
                    'external_account_id' => $connection->external_account_id,
                    'format'              => $existingItem?->format ?? 'unknown',
                    'external_id'         => $videoId,
                    'url'                 => $existingItem?->url ?? "https://www.youtube.com/watch?v={$videoId}",
                    'title_or_caption'    => $existingItem?->title_or_caption ?? "YouTube Video {$videoId}",
                    'published_at'        => $existingItem?->published_at?->toIso8601String(),
                ],
                [
                    'source_mode'           => 'youtube_reporting_a1',
                    'metric_schema_version' => 'v1_reporting_reach',
                    'impressions'           => $impressions,
                    'ctr'                   => $ctrPct,
                    'platform_extras_json'  => ['report_job_id' => $jobId],
                ],
                $settledAt,
                $connection,
                recordPeriodic: true,
                verifiedOwnerConnection: true
            );

            $updated++;
        }

        return ['job_id' => $jobId, 'updated_items' => $updated];
    }

    /**
     * @return array<string, int>
     */
    private function fetchAdTrafficViews(string $token, string $startDate, string $endDate): array
    {
        try {
            $res = Http::timeout(8)
                ->withToken($token)
                ->get('https://youtubeanalytics.googleapis.com/v2/reports', [
                    'ids'        => 'channel==MINE',
                    'startDate'  => $startDate,
                    'endDate'    => $endDate,
                    'metrics'    => 'views',
                    'dimensions' => 'video',
                    'filters'    => 'insightTrafficSourceType==ADVERTISING',
                    'maxResults' => 100,
                ]);

            if (!$res->successful()) {
                return [];
            }

            $map = [];
            foreach ($res->json('rows') ?? [] as $r) {
                if (isset($r[0], $r[1])) {
                    $map[(string) $r[0]] = (int) $r[1];
                }
            }

            return $map;
        } catch (\Throwable) {
            return [];
        }
    }

    /**
     * @param  string[]  $headers
     * @param  array<int, mixed>  $row
     * @return array<string, mixed>
     */
    private function mapAnalyticsRow(array $headers, array $row): array
    {
        $out = [];
        foreach ($headers as $idx => $name) {
            if (array_key_exists($idx, $row)) {
                $out[$name] = $row[$idx];
            }
        }

        return $out;
    }
}
