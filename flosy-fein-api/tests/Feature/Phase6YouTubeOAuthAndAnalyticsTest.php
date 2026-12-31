<?php

namespace Tests\Feature;

use App\Jobs\YouTubeReportingJob;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\Adapters\YouTubeAnalyticsAdapter;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase6YouTubeOAuthAndAnalyticsTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_oauth_connect_single_use_csrf_callback_and_encrypted_token_hiding(): void
    {
        Config::set('services.google.client_id', 'google-client-id-test');
        Config::set('services.google.client_secret', 'google-client-secret-test');

        $user = User::create(['name' => 'OAuthU', 'email' => 'oauth_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        // 1. Issue state & auth URL
        $connectRes = $this->getJson('/api/oauth/youtube/connect')->assertStatus(200);
        $state = $connectRes->json('data.state');
        $this->assertStringContainsString('youtube.readonly', $connectRes->json('data.auth_url'));
        $this->assertStringContainsString('yt-analytics.readonly', $connectRes->json('data.auth_url'));

        Http::fake([
            'oauth2.googleapis.com/token' => Http::response([
                'access_token'  => 'ya29.secret_access_token_123',
                'refresh_token' => '1//secret_refresh_token_456',
                'expires_in'    => 3600,
                'scope'         => 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
            ], 200),
            'www.googleapis.com/youtube/v3/channels*' => Http::response([
                'items' => [[
                    'id'      => 'UCownedOAuth000000000001',
                    'snippet' => ['title' => 'My Official Channel', 'customUrl' => '@official'],
                ]],
            ], 200),
        ]);

        // 2. Callback succeeds, encrypts tokens in DB, hides tokens in JSON
        $cb = $this->getJson("/api/oauth/youtube/callback?code=authcode123&state={$state}")->assertStatus(200);
        $cb->assertJsonMissing(['access_token' => 'ya29.secret_access_token_123']);
        $cb->assertJsonMissing(['refresh_token' => '1//secret_refresh_token_456']);
        $this->assertTrue($cb->json('data.has_oauth_tokens'));
        $this->assertSame('oauth', $cb->json('data.auth_mode'));

        $rawDbToken = DB::table('platform_connections')->where('user_id', $user->id)->value('access_token');
        $this->assertNotSame('ya29.secret_access_token_123', $rawDbToken);

        // 3. Replaying the same CSRF state MUST fail (single-use)
        $this->getJson("/api/oauth/youtube/callback?code=authcode123&state={$state}")->assertStatus(422);
    }

    public function test_2_analytics_v2_and_reporting_api_preserve_unspecified_unknown_and_isolate_from_v3(): void
    {
        Config::set('services.google.client_id', 'cid');
        Config::set('services.google.client_secret', 'csec');

        $user = User::create(['name' => 'Ana', 'email' => 'ana_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCana0000000000000000001',
            'auth_mode'           => 'oauth',
            'access_token'        => 'expired-token',
            'refresh_token'       => 'valid-refresh-token',
            'token_expires_at'    => Carbon::now('UTC')->subMinutes(10),
            'status'              => 'active',
        ]);

        // Pre-existing youtube_data_v3 item & milestone snapshot (MUST NEVER be overwritten by 72h delayed analytics)
        $shortItem = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3',
            'external_account_id' => $conn->external_account_id, 'format' => 'unknown',
            'external_id' => 'vid_short_1', 'url' => 'https://youtube.com/watch?v=vid_short_1',
            'title_or_caption' => 'Short Video', 'duration_sec' => 45,
            'published_at' => Carbon::now('UTC')->subDays(10),
        ]);
        ContentMetricSnapshot::create([
            'content_item_id' => $shortItem->id, 'snapshot_type' => 'milestone', 'milestone_label' => '24h',
            'target_offset_sec' => 0, 'idempotency_key' => 'milestone:youtube_data_v3:24h',
            'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
            'seconds_since_publish' => 86400, 'captured_at' => Carbon::now('UTC')->subDays(9), 'views' => 1200,
        ]);

        $unspecItem = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3',
            'external_account_id' => $conn->external_account_id, 'format' => 'unknown',
            'external_id' => 'vid_unspec_1', 'url' => 'https://youtube.com/watch?v=vid_unspec_1',
            'title_or_caption' => 'Unspecified Video', 'duration_sec' => 50,
            'published_at' => Carbon::now('UTC')->subDays(12),
        ]);

        $csvBody = "video_id,video_thumbnail_impressions,video_thumbnail_impressions_click_rate\n"
            . "vid_short_1,45000,0.082\n";

        Http::fake([
            'oauth2.googleapis.com/token' => Http::response([
                'access_token' => 'ya29.refreshed_access_token',
                'expires_in'   => 3600,
            ], 200),
            'youtubeanalytics.googleapis.com/v2/reports*' => function ($req) {
                if (($req->data()['filters'] ?? '') === 'insightTrafficSourceType==ADVERTISING') {
                    return Http::response(['rows' => [['vid_short_1', 300]]], 200);
                }

                return Http::response([
                    'columnHeaders' => [
                        ['name' => 'video'],
                        ['name' => 'creatorContentType'],
                        ['name' => 'views'],
                        ['name' => 'estimatedMinutesWatched'],
                        ['name' => 'averageViewDuration'],
                        ['name' => 'subscribersGained'],
                        ['name' => 'subscribersLost'],
                    ],
                    'rows' => [
                        ['vid_short_1', 'SHORTS', 8500, 3200, 38.5, 42, 3],
                        ['vid_unspec_1', 'UNSPECIFIED', 1900, 950, 44.0, 5, 1],
                    ],
                ], 200);
            },
            'youtubereporting.googleapis.com/v1/jobs' => Http::response([
                'jobs' => [['id' => 'job_reach_1', 'reportTypeId' => 'channel_reach_basic_a1']],
            ], 200),
            'youtubereporting.googleapis.com/v1/jobs/job_reach_1/reports' => Http::response([
                'reports' => [['id' => 'rep_1', 'downloadUrl' => 'https://youtubereporting.googleapis.com/v1/media/rep_1']],
            ], 200),
            'youtubereporting.googleapis.com/v1/media/rep_1' => Http::response($csvBody, 200),
        ]);

        $adapter = app(YouTubeAnalyticsAdapter::class);
        $anaRes = $adapter->syncAnalyticsMetrics($conn);
        $repRes = $adapter->syncReachReportingCsv($conn);

        $this->assertSame(2, $anaRes['updated_items']);
        $this->assertSame(1, $repRes['updated_items']);

        // SHORTS classified as 'short'; UNSPECIFIED MUST remain 'unknown'
        $this->assertSame('short', $shortItem->fresh()->format);
        $this->assertSame('unknown', $unspecItem->fresh()->format);

        // youtube_data_v3 24h snapshot remains 100% untouched (1200 views)
        $v3Snap = ContentMetricSnapshot::where('content_item_id', $shortItem->id)
            ->where('idempotency_key', 'milestone:youtube_data_v3:24h')
            ->firstOrFail();
        $this->assertSame(1200, $v3Snap->views);

        // Analytics v2 & Reporting A1 snapshots exist separately with AVD, Ads traffic, Impressions, and CTR%
        $anaSnap = ContentMetricSnapshot::where('content_item_id', $shortItem->id)
            ->where('source_mode', 'youtube_analytics_v2')
            ->firstOrFail();
        $this->assertSame(38.5, (float) $anaSnap->avg_watch_sec);
        $this->assertSame(300, $anaSnap->platform_extras_json['advertising_views']);

        $repSnap = ContentMetricSnapshot::where('content_item_id', $shortItem->id)
            ->where('source_mode', 'youtube_reporting_a1')
            ->firstOrFail();
        $this->assertSame(45000, $repSnap->impressions);
        $this->assertSame(8.2, (float) $repSnap->ctr);
    }

    public function test_3_disconnect_preserves_history_idor_blocked_and_kill_switch_stops_job(): void
    {
        $userA = User::create(['name' => 'OA', 'email' => 'oa_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $userB = User::create(['name' => 'OB', 'email' => 'ob_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);

        $connA = PlatformConnection::create([
            'user_id' => $userA->id, 'platform' => 'youtube', 'external_account_id' => 'UCoa00000000000000000001',
            'auth_mode' => 'oauth', 'access_token' => 'secret-tok', 'refresh_token' => 'secret-ref', 'status' => 'active',
        ]);
        $itemA = ContentItem::create([
            'user_id' => $userA->id, 'platform_connection_id' => $connA->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_analytics_v2',
            'external_account_id' => $connA->external_account_id, 'format' => 'long',
            'external_id' => 'oa_v1', 'url' => 'https://youtube.com/watch?v=oa_v1', 'title_or_caption' => 'OA Video',
        ]);
        ContentMetricSnapshot::create([
            'content_item_id' => $itemA->id, 'snapshot_type' => 'periodic', 'idempotency_key' => 'periodic:youtube_analytics_v2:2026-12-20-00',
            'source_mode' => 'youtube_analytics_v2', 'metric_schema_version' => 'v2_analytics',
            'captured_at' => Carbon::now('UTC')->subDays(2), 'views' => 4400, 'avg_watch_sec' => 120.5,
        ]);

        // Cross-user disconnect blocked with 404
        Sanctum::actingAs($userB);
        $this->postJson('/api/oauth/youtube/disconnect', ['connection_id' => $connA->id])->assertStatus(404);

        // Kill-switch prevents YouTubeReportingJob from firing HTTP calls
        Http::fake(function () {
            $this->fail('HTTP should not run when FEATURE_YOUTUBE_OAUTH=false');
        });
        Config::set('intelligence.youtube_oauth_enabled', false);
        (new YouTubeReportingJob($connA->id, $userA->id))->handle(app(YouTubeAnalyticsAdapter::class));

        // Owner disconnect clears credentials while preserving historical ContentItem and snapshots
        Sanctum::actingAs($userA);
        $this->postJson('/api/oauth/youtube/disconnect', ['connection_id' => $connA->id])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'disconnected');

        $freshConn = $connA->fresh();
        $this->assertNull($freshConn->access_token);
        $this->assertNull($freshConn->refresh_token);
        $this->assertSame(1, ContentItem::where('id', $itemA->id)->count());
        $this->assertSame(1, ContentMetricSnapshot::where('content_item_id', $itemA->id)->count());
    }
}
