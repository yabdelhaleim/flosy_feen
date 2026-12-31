<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentRecommendation;
use App\Models\Goal;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\ContentSnapshotRecorder;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;
use Tests\TestCase;

class ContentStorageFoundationTest extends TestCase
{
    use RefreshDatabase;

    private ContentSnapshotRecorder $recorder;

    protected function setUp(): void
    {
        parent::setUp();
        $this->recorder = app(ContentSnapshotRecorder::class);
    }

    private function makeUser(string $prefix = 'creator'): User
    {
        return User::create([
            'name'          => ucfirst($prefix) . ' Test',
            'email'         => $prefix . '_' . uniqid() . '@example.com',
            'password'      => bcrypt('password123'),
            'salary_amount' => 15000,
            'salary_day'    => 25,
        ]);
    }

    public function test_schema_columns_exist_and_connection_encrypts_and_hides_oauth_tokens(): void
    {
        $this->assertTrue(Schema::hasColumns('platform_connections', ['id', 'user_id', 'platform', 'external_account_id', 'auth_mode', 'status', 'access_token', 'refresh_token']));
        $this->assertTrue(Schema::hasColumns('content_items', ['id', 'user_id', 'platform_connection_id', 'ownership_scope', 'discovery_source', 'external_account_id', 'latest_metric_provenance_json']));
        $this->assertTrue(Schema::hasColumns('content_metric_snapshots', ['id', 'content_item_id', 'idempotency_key', 'source_mode', 'seconds_since_publish', 'views', 'unique_reach', 'impressions']));
        $this->assertTrue(Schema::hasColumns('content_recommendations', ['id', 'user_id', 'platform_connection_id', 'goal_id', 'linked_content_item_id', 'status']));

        $user = $this->makeUser();
        $conn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCtestchannel0000000001',
            'account_handle'      => '@vantadev',
            'account_type'        => 'channel',
            'timezone'            => 'Africa/Cairo',
            'auth_mode'           => 'oauth',
            'access_token'        => 'secret-access-token-123',
            'refresh_token'       => 'secret-refresh-token-456',
            'status'              => 'active',
        ]);

        $rawRow = DB::table('platform_connections')->where('id', $conn->id)->first();
        $this->assertNotSame('secret-access-token-123', $rawRow->access_token);
        $this->assertNotSame('secret-refresh-token-456', $rawRow->refresh_token);

        $serialized = $conn->toArray();
        $this->assertArrayNotHasKey('access_token', $serialized);
        $this->assertArrayNotHasKey('refresh_token', $serialized);
        $this->assertTrue($serialized['has_oauth_tokens']);
        $this->assertSame('secret-access-token-123', $conn->fresh()->access_token);
        $this->assertSame('oauth', $conn->auth_mode);
        $this->assertSame('active', $conn->status);
    }

    public function test_disconnect_vs_hard_delete_preserves_historical_content_and_snapshots(): void
    {
        $user = $this->makeUser();
        $conn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCpreserve000000000001',
            'auth_mode'           => 'oauth',
            'access_token'        => 'tok-abc',
            'refresh_token'       => 'ref-xyz',
            'status'              => 'active',
        ]);

        $publishedAt = Carbon::parse('2026-12-01T10:00:00Z');
        $item = $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_preserve_1',
                'url'              => 'https://youtube.com/watch?v=vid_preserve_1',
                'title_or_caption' => 'حلقة محفوظة',
                'ownership_scope'  => 'owned',
                'discovery_source' => 'youtube_oauth',
                'published_at'     => $publishedAt,
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 1500, 'likes' => 90],
            $publishedAt->copy()->addHours(24),
            $conn,
            true,
            true
        );

        // 1. Disconnect preserves connection row, clears credentials, sets status, preserves items/snapshots
        $disconnected = $this->recorder->disconnectConnection($conn, 'disconnected');
        $this->assertSame('disconnected', $disconnected->status);
        $this->assertNull($disconnected->access_token);
        $this->assertNull($disconnected->refresh_token);
        $this->assertFalse($disconnected->has_oauth_tokens);
        $this->assertSame($conn->id, $item->fresh()->platform_connection_id);
        $this->assertDatabaseCount('content_metric_snapshots', 2);

        // 2. Hard delete nulls platform_connection_id cleanly via nullOnDelete(), retaining content & snapshots
        $conn->delete();
        $itemFresh = $item->fresh();
        $this->assertNotNull($itemFresh);
        $this->assertNull($itemFresh->platform_connection_id);
        $this->assertDatabaseCount('content_metric_snapshots', 2);

        // 3. Reconnecting relinks cleanly to the existing ContentItem without duplicating rows
        $newConn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCpreserve000000000001',
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);

        $relinked = $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_preserve_1',
                'url'              => 'https://youtube.com/watch?v=vid_preserve_1',
                'title_or_caption' => 'حلقة محفوظة',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 2100],
            $publishedAt->copy()->addHours(48),
            $newConn,
            true,
            true
        );

        $this->assertSame($item->id, $relinked->id);
        $this->assertSame($newConn->id, $relinked->platform_connection_id);
        $this->assertDatabaseCount('content_items', 1);
    }

    public function test_nullable_connection_prevents_duplicates_isolates_users_and_reconciles_rss_to_oauth(): void
    {
        $userA = $this->makeUser('userA');
        $userB = $this->makeUser('userB');
        $t0 = Carbon::parse('2026-12-10T10:00:00Z');

        // User A discovers competitor video twice with null platform_connection_id (RSS) -> single row
        $compA1 = $this->recorder->recordObservation(
            $userA,
            [
                'platform'            => 'youtube',
                'external_id'         => 'shared_public_vid',
                'external_account_id' => 'UCmychannel_001',
                'url'                 => 'https://youtube.com/watch?v=shared_public_vid',
                'title_or_caption'    => 'منافس أو قناة قبل الربط',
                'ownership_scope'     => 'competitor',
                'discovery_source'    => 'youtube_rss',
                'format'              => 'unknown',
                'published_at'        => $t0,
            ],
            ['source_mode' => 'youtube_rss', 'views' => 400, 'likes' => null],
            $t0->copy()->addHours(5)
        );

        $compA2 = $this->recorder->recordObservation(
            $userA,
            [
                'platform'            => 'youtube',
                'external_id'         => 'shared_public_vid',
                'external_account_id' => 'UCmychannel_001',
                'url'                 => 'https://youtube.com/watch?v=shared_public_vid',
                'title_or_caption'    => 'منافس أو قناة قبل الربط',
                'ownership_scope'     => 'competitor',
                'discovery_source'    => 'youtube_rss',
            ],
            ['source_mode' => 'youtube_rss', 'views' => 450],
            $t0->copy()->addHours(6)
        );

        $this->assertSame($compA1->id, $compA2->id);
        $this->assertSame('youtube_rss', $compA2->discovery_source);

        // Seeing the video without verifiedOwnerConnection MUST NOT promote ownership_scope to owned
        $oauthConnOther = PlatformConnection::create([
            'user_id'             => $userA->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCmychannel_001',
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);
        $unverifiedSeen = $this->recorder->recordObservation(
            $userA,
            [
                'platform'         => 'youtube',
                'external_id'      => 'shared_public_vid',
                'url'              => 'https://youtube.com/watch?v=shared_public_vid',
                'title_or_caption' => 'منافس أو قناة قبل الربط',
                'discovery_source' => 'youtube_oauth',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 500, 'likes' => 15],
            $t0->copy()->addHours(7),
            $oauthConnOther,
            true,
            false
        );
        $this->assertSame('competitor', $unverifiedSeen->ownership_scope);
        $this->assertSame('youtube_rss', $unverifiedSeen->discovery_source);

        // Verified owner connection reconciliation upgrades format/link and ownership while keeping discovery_source
        $verified = $this->recorder->recordObservation(
            $userA,
            [
                'platform'         => 'youtube',
                'external_id'      => 'shared_public_vid',
                'url'              => 'https://youtube.com/watch?v=shared_public_vid',
                'title_or_caption' => 'منافس أو قناة قبل الربط',
                'format'           => 'long',
                'duration_sec'     => 420,
            ],
            ['source_mode' => 'youtube_analytics_v2', 'views' => 520, 'avg_watch_sec' => 185.5],
            $t0->copy()->addHours(24),
            $oauthConnOther,
            false,
            true
        );

        $this->assertSame($compA1->id, $verified->id);
        $this->assertSame('owned', $verified->ownership_scope);
        $this->assertSame('youtube_rss', $verified->discovery_source);
        $this->assertSame('long', $verified->format);
        $this->assertSame(420, $verified->duration_sec);

        // User B records identical external_id -> completely isolated row
        $compB = $this->recorder->recordObservation(
            $userB,
            [
                'platform'         => 'youtube',
                'external_id'      => 'shared_public_vid',
                'url'              => 'https://youtube.com/watch?v=shared_public_vid',
                'title_or_caption' => 'نفس الفيديو لمستخدم تاني',
            ],
            ['source_mode' => 'youtube_rss', 'views' => 530],
            $t0->copy()->addHours(24)
        );
        $this->assertNotSame($compA1->id, $compB->id);
        $this->assertDatabaseCount('content_items', 2);
    }

    public function test_distinguishes_zero_from_null_sources_milestones_90d_365d_and_provenance(): void
    {
        $user = $this->makeUser();
        $pub = Carbon::parse('2026-01-01T00:00:00Z');

        // 10:00 UTC Data API: views=5000, likes=0 (true zero!), comments=20, shares=null (unavailable)
        $item = $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_metrics_1',
                'url'              => 'https://youtube.com/watch?v=vid_metrics_1',
                'title_or_caption' => 'محتوى باختبار الأصفار والمصادر',
                'published_at'     => $pub,
            ],
            [
                'source_mode' => 'youtube_data_v3',
                'views'       => 5000,
                'likes'       => 0,
                'comments'    => 20,
                'shares'      => null,
            ],
            $pub->copy()->addHours(21) // 21:00 UTC -> offset 3h from 24h target
        );

        $snapApi = ContentMetricSnapshot::where('content_item_id', $item->id)
            ->where('snapshot_type', 'periodic')
            ->firstOrFail();
        $this->assertSame(0, $snapApi->likes);
        $this->assertNull($snapApi->shares);
        $this->assertSame(75600, $snapApi->seconds_since_publish);

        // Same hour 21:45 UTC in youtube_rss does NOT collide with youtube_data_v3 milestone or periodic
        $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_metrics_1',
                'url'              => 'https://youtube.com/watch?v=vid_metrics_1',
                'title_or_caption' => 'محتوى باختبار الأصفار والمصادر',
            ],
            [
                'source_mode' => 'youtube_rss',
                'views'       => 5500,
                'likes'       => null,
                'comments'    => null,
            ],
            $pub->copy()->addHours(21)->addMinutes(45)
        );

        $item->refresh();
        $this->assertSame(5500, $item->latest_views);
        $this->assertSame(0, $item->latest_likes);
        $this->assertSame(20, $item->latest_comments);
        $this->assertSame('youtube_rss', $item->latest_metric_provenance_json['views']['source']);
        $this->assertSame('youtube_data_v3', $item->latest_metric_provenance_json['likes']['source']);
        $this->assertSame('youtube_data_v3', $item->latest_metric_provenance_json['comments']['source']);

        // Out-of-order stale API observation (19:00 UTC) must NOT regress provenance or views
        $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_metrics_1',
                'url'              => 'https://youtube.com/watch?v=vid_metrics_1',
                'title_or_caption' => 'محتوى باختبار الأصفار والمصادر',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 4200, 'likes' => 999],
            $pub->copy()->addHours(19)
        );
        $this->assertSame(5500, $item->fresh()->latest_views);
        $this->assertSame(0, $item->fresh()->latest_likes);

        // Milestone refinement: 23h50m (offset 600s) beats 21h (10800s), equal tie 24h10m (600s) does NOT overwrite
        $closer = $pub->copy()->addHours(23)->addMinutes(50);
        $tie = $pub->copy()->addHours(24)->addMinutes(10);
        $this->recorder->recordObservation(
            $user,
            ['platform' => 'youtube', 'external_id' => 'vid_metrics_1', 'url' => 'u', 'title_or_caption' => 't'],
            ['source_mode' => 'youtube_data_v3', 'views' => 6100],
            $closer,
            null,
            false // recordPeriodic=false skips periodic row!
        );
        $this->recorder->recordObservation(
            $user,
            ['platform' => 'youtube', 'external_id' => 'vid_metrics_1', 'url' => 'u', 'title_or_caption' => 't'],
            ['source_mode' => 'youtube_data_v3', 'views' => 6300],
            $tie,
            null,
            false
        );

        $ms24 = ContentMetricSnapshot::where('content_item_id', $item->id)
            ->where('idempotency_key', 'milestone:youtube_data_v3:24h')
            ->firstOrFail();
        $this->assertSame(600, $ms24->target_offset_sec);
        $this->assertSame(6100, $ms24->views); // tie 6300 did not overwrite 6100

        // Verify 90d & 365d milestones + Analytics/Reporting sources
        $this->recorder->recordObservation(
            $user,
            ['platform' => 'youtube', 'external_id' => 'vid_metrics_1', 'url' => 'https://youtube.com/watch?v=vid_metrics_1', 'title_or_caption' => 'محتوى باختبار الأصفار والمصادر'],
            ['source_mode' => 'youtube_analytics_v2', 'views' => 12000, 'avg_watch_sec' => 210.4],
            $pub->copy()->addDays(90),
            null,
            false
        );
        $this->recorder->recordObservation(
            $user,
            ['platform' => 'youtube', 'external_id' => 'vid_metrics_1', 'url' => 'https://youtube.com/watch?v=vid_metrics_1', 'title_or_caption' => 'محتوى باختبار الأصفار والمصادر'],
            ['source_mode' => 'youtube_reporting_a1', 'views' => 25000, 'impressions' => 300000, 'ctr' => 6.45],
            $pub->copy()->addDays(365),
            null,
            false
        );

        $this->assertSame(['24h'], $this->recorder->getCapturedMilestoneLabels($item, 'youtube_data_v3'));
        $this->assertSame(['90d'], $this->recorder->getCapturedMilestoneLabels($item, 'youtube_analytics_v2'));
        $this->assertSame(['365d'], $this->recorder->getCapturedMilestoneLabels($item, 'youtube_reporting_a1'));
    }

    public function test_ownership_promotion_safety_prevents_unverified_promotion_of_null_account_items(): void
    {
        $user = $this->makeUser('promo');
        $t0 = Carbon::parse('2026-12-05T10:00:00Z');

        $oauthConn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCverified_owner_1',
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);

        // 1. Existing competitor item with NULL external_account_id
        $compNull = $this->recorder->recordObservation(
            $user,
            [
                'platform'            => 'youtube',
                'external_id'         => 'vid_comp_null',
                'external_account_id' => null,
                'url'                 => 'https://youtube.com/watch?v=vid_comp_null',
                'title_or_caption'    => 'منافس بدون معرف قناة',
                'ownership_scope'     => 'competitor',
                'discovery_source'    => 'youtube_rss',
            ],
            ['source_mode' => 'youtube_rss', 'views' => 100],
            $t0
        );

        // Passing verifiedOwnerConnection=true WITHOUT explicit itemData['external_account_id'] MUST NOT promote
        $afterComp = $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_comp_null',
                'url'              => 'https://youtube.com/watch?v=vid_comp_null',
                'title_or_caption' => 'منافس بدون معرف قناة',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 150],
            $t0->copy()->addHour(),
            $oauthConn,
            true,
            true
        );
        $this->assertSame('competitor', $afterComp->ownership_scope);
        $this->assertNull($afterComp->platform_connection_id);
        $this->assertNull($afterComp->external_account_id);

        // 2. Existing market_sample item with NULL external_account_id stays market_sample
        $mktNull = $this->recorder->recordObservation(
            $user,
            [
                'platform'            => 'youtube',
                'external_id'         => 'vid_mkt_null',
                'external_account_id' => null,
                'url'                 => 'https://youtube.com/watch?v=vid_mkt_null',
                'title_or_caption'    => 'عينة سوق',
                'ownership_scope'     => 'market_sample',
                'discovery_source'    => 'youtube_data_v3',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 300],
            $t0
        );
        $this->assertSame('market_sample', $mktNull->ownership_scope);

        $afterMkt = $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_mkt_null',
                'url'              => 'https://youtube.com/watch?v=vid_mkt_null',
                'title_or_caption' => 'عينة سوق',
            ],
            ['source_mode' => 'youtube_analytics_v2', 'views' => 350],
            $t0->copy()->addHour(),
            $oauthConn,
            true,
            true
        );
        $this->assertSame('market_sample', $afterMkt->ownership_scope);
        $this->assertNull($afterMkt->platform_connection_id);

        // 3. Explicit matching external_account_id with verified owner OAuth DOES promote cleanly
        $promoted = $this->recorder->recordObservation(
            $user,
            [
                'platform'            => 'youtube',
                'external_id'         => 'vid_mkt_null',
                'external_account_id' => 'UCverified_owner_1',
                'url'                 => 'https://youtube.com/watch?v=vid_mkt_null',
                'title_or_caption'    => 'عينة سوق',
            ],
            ['source_mode' => 'youtube_analytics_v2', 'views' => 400],
            $t0->copy()->addHours(2),
            $oauthConn,
            true,
            true
        );
        $this->assertSame('owned', $promoted->ownership_scope);
        $this->assertSame($oauthConn->id, $promoted->platform_connection_id);
        $this->assertSame('UCverified_owner_1', $promoted->external_account_id);
        $this->assertSame('youtube_data_v3', $promoted->discovery_source);

        // 4. Unverified connection (public_handle) MUST NOT promote even with matching explicit account ID
        $publicConn = PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCpublic_only',
            'auth_mode'           => 'public_handle',
            'status'              => 'active',
        ]);
        $unverified = $this->recorder->recordObservation(
            $user,
            [
                'platform'            => 'youtube',
                'external_id'         => 'vid_comp_null',
                'external_account_id' => 'UCpublic_only',
                'url'                 => 'https://youtube.com/watch?v=vid_comp_null',
                'title_or_caption'    => 'منافس بدون معرف قناة',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 220],
            $t0->copy()->addHours(2),
            $publicConn,
            true,
            true
        );
        $this->assertSame('competitor', $unverified->ownership_scope);

        // 5. Conflicting non-null external_account_id throws InvalidArgumentException
        $this->expectException(InvalidArgumentException::class);
        $this->recorder->recordObservation(
            $user,
            [
                'platform'            => 'youtube',
                'external_id'         => 'vid_mkt_null',
                'external_account_id' => 'UCother_channel_999',
                'url'                 => 'https://youtube.com/watch?v=vid_mkt_null',
                'title_or_caption'    => 'عينة سوق',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 450],
            $t0->copy()->addHours(3),
            $oauthConn
        );
    }

    public function test_metadata_monotonicity_protects_newer_fields_while_filling_nulls(): void
    {
        $user = $this->makeUser('meta');
        $tNew = Carbon::parse('2026-12-15T12:00:00Z');
        $tOld = Carbon::parse('2026-12-15T10:00:00Z');

        // Record newer 12:00 observation with url, title, duration, tokens — angle_tag deliberately NULL
        $item = $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_meta_mono',
                'url'              => 'https://youtube.com/watch?v=new_url',
                'title_or_caption' => 'العنوان الأحدث والمحسّن',
                'duration_sec'     => 620,
                'tokens_json'      => ['جديد', 'محسن'],
                'angle_tag'        => null,
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 1000],
            $tNew
        );

        // Older 10:00 stale observation attempts to overwrite title/url/duration/tokens AND provides non-null angle_tag
        $this->recorder->recordObservation(
            $user,
            [
                'platform'         => 'youtube',
                'external_id'      => 'vid_meta_mono',
                'url'              => 'https://youtube.com/watch?v=stale_old_url',
                'title_or_caption' => 'عنوان قديم جداً',
                'duration_sec'     => 300,
                'tokens_json'      => ['قديم'],
                'angle_tag'        => 'tutorial',
            ],
            ['source_mode' => 'youtube_data_v3', 'views' => 700],
            $tOld
        );

        $item->refresh();
        $this->assertSame('https://youtube.com/watch?v=new_url', $item->url);
        $this->assertSame('العنوان الأحدث والمحسّن', $item->title_or_caption);
        $this->assertSame(620, $item->duration_sec);
        $this->assertSame(['جديد', 'محسن'], $item->tokens_json);
        $this->assertSame('tutorial', $item->angle_tag); // Null field cleanly filled!
        $this->assertSame(1000, $item->latest_views);
    }

    public function test_enforces_strict_ownership_platform_validation_and_loud_db_errors(): void
    {
        $userA = $this->makeUser('ownerA');
        $userB = $this->makeUser('ownerB');

        $connA = PlatformConnection::create([
            'user_id'             => $userA->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCownerA',
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);

        // Cross-user connection rejected
        $this->expectException(InvalidArgumentException::class);
        try {
            $this->recorder->recordObservation(
                $userB,
                ['platform' => 'youtube', 'external_id' => 'v_bad', 'url' => 'u', 'title_or_caption' => 't'],
                ['source_mode' => 'youtube_data_v3', 'views' => 10],
                Carbon::now(),
                $connA
            );
        } finally {
            // Confirm FK failure (missing user_id=999999) throws loudly instead of silent ignore!
            $threwFk = false;
            try {
                $this->recorder->recordObservation(
                    999999,
                    ['platform' => 'youtube', 'external_id' => 'v_fk', 'url' => 'u', 'title_or_caption' => 't'],
                    ['source_mode' => 'youtube_data_v3', 'views' => 10],
                    Carbon::now()
                );
            } catch (QueryException) {
                $threwFk = true;
            }
            $this->assertTrue($threwFk, 'Foreign key violation must never be silently swallowed.');

            // Cross-user Recommendation -> Goal & ContentItem linkage rejected cleanly
            $goalB = Goal::create([
                'user_id'       => $userB->id,
                'title'         => 'هدف B',
                'domain'        => 'content',
                'total_hours'   => 10,
                'daily_minutes' => 30,
                'start_date'    => Carbon::today()->toDateString(),
                'deadline'      => Carbon::today()->addDays(10)->toDateString(),
                'status'        => 'active',
            ]);
            $recA = ContentRecommendation::create([
                'user_id'       => $userA->id,
                'platform'      => 'youtube',
                'target_format' => 'long',
                'topic_label'   => 'توصية A',
                'status'        => 'suggested',
            ]);

            $threwCrossGoal = false;
            try {
                $this->recorder->linkRecommendation($recA, $goalB);
            } catch (InvalidArgumentException) {
                $threwCrossGoal = true;
            }
            $this->assertTrue($threwCrossGoal);
            $this->assertNull($recA->fresh()->goal_id);
        }
    }

    public function test_link_recommendation_validation_disconnect_status_and_required_inputs(): void
    {
        $userA = $this->makeUser('linkA');
        $userB = $this->makeUser('linkB');

        $connB = PlatformConnection::create([
            'user_id'             => $userB->id,
            'platform'            => 'youtube',
            'external_account_id' => 'UCb',
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);
        $connAIg = PlatformConnection::create([
            'user_id'             => $userA->id,
            'platform'            => 'instagram',
            'external_account_id' => 'IGa',
            'auth_mode'           => 'oauth',
            'status'              => 'active',
        ]);
        $itemB = $this->recorder->recordObservation(
            $userB,
            ['platform' => 'youtube', 'external_id' => 'vidB', 'url' => 'uB', 'title_or_caption' => 'tB'],
            ['source_mode' => 'youtube_data_v3', 'views' => 10],
            Carbon::now()
        );
        $itemAIg = $this->recorder->recordObservation(
            $userA,
            ['platform' => 'instagram', 'external_id' => 'igA', 'url' => 'uIg', 'title_or_caption' => 'tIg'],
            ['source_mode' => 'instagram_graph', 'views' => 20],
            Carbon::now(),
            $connAIg
        );

        $recA = ContentRecommendation::create([
            'user_id'       => $userA->id,
            'platform'      => 'youtube',
            'target_format' => 'long',
            'topic_label'   => 'توصية A',
            'status'        => 'suggested',
        ]);

        // 1. Cross-user ContentItem rejected
        try {
            $this->recorder->linkRecommendation($recA, null, $itemB);
            $this->fail('Expected cross-user ContentItem rejection.');
        } catch (InvalidArgumentException) {
            $this->assertNull($recA->fresh()->linked_content_item_id);
        }

        // 2. Cross-platform ContentItem rejected
        try {
            $this->recorder->linkRecommendation($recA, null, $itemAIg);
            $this->fail('Expected cross-platform ContentItem rejection.');
        } catch (InvalidArgumentException) {
            $this->assertNull($recA->fresh()->linked_content_item_id);
        }

        // 3. Cross-user PlatformConnection rejected
        try {
            $this->recorder->linkRecommendation($recA, null, null, $connB);
            $this->fail('Expected cross-user PlatformConnection rejection.');
        } catch (InvalidArgumentException) {
            $this->assertNull($recA->fresh()->platform_connection_id);
        }

        // 4. Cross-platform PlatformConnection rejected
        try {
            $this->recorder->linkRecommendation($recA, null, null, $connAIg);
            $this->fail('Expected cross-platform PlatformConnection rejection.');
        } catch (InvalidArgumentException) {
            $this->assertNull($recA->fresh()->platform_connection_id);
        }

        // 5. Invalid disconnect status rejected
        try {
            $this->recorder->disconnectConnection($connAIg, 'bogus_status');
            $this->fail('Expected InvalidArgumentException on invalid disconnect status.');
        } catch (InvalidArgumentException) {
            $this->assertSame('active', $connAIg->fresh()->status);
        }

        // 6. Missing required observation fields rejected
        $this->expectException(InvalidArgumentException::class);
        $this->recorder->recordObservation(
            $userA,
            ['platform' => 'youtube', 'external_id' => '', 'url' => 'u', 'title_or_caption' => 't'],
            ['source_mode' => 'youtube_data_v3', 'views' => 1],
            Carbon::now()
        );
    }

    public function test_phase1_migrations_roll_back_in_dependency_safe_reverse_order(): void
    {
        $paths = [
            'database/migrations/2026_12_31_000004_create_content_recommendations_table.php',
            'database/migrations/2026_12_31_000003_create_content_metric_snapshots_table.php',
            'database/migrations/2026_12_31_000002_create_content_items_table.php',
            'database/migrations/2026_12_31_000001_create_platform_connections_table.php',
        ];

        foreach ($paths as $path) {
            $migration = require base_path($path);
            $migration->down();
        }

        $this->assertFalse(Schema::hasTable('content_recommendations'));
        $this->assertFalse(Schema::hasTable('content_metric_snapshots'));
        $this->assertFalse(Schema::hasTable('content_items'));
        $this->assertFalse(Schema::hasTable('platform_connections'));

        // Re-migrate forward in dependency order cleanly
        foreach (array_reverse($paths) as $path) {
            $migration = require base_path($path);
            $migration->up();
        }

        $this->assertTrue(Schema::hasTable('platform_connections'));
        $this->assertTrue(Schema::hasTable('content_items'));
        $this->assertTrue(Schema::hasTable('content_metric_snapshots'));
        $this->assertTrue(Schema::hasTable('content_recommendations'));
    }
}
