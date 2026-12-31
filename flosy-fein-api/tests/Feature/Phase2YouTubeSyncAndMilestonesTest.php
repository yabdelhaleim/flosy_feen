<?php

namespace Tests\Feature;

use App\Jobs\ScanDueMilestonesJob;
use App\Jobs\SyncPlatformContentJob;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\Adapters\YouTubePublicAdapter;
use App\Services\Intelligence\ContentSnapshotRecorder;
use App\Services\Intelligence\ContentSyncService;
use App\Services\Intelligence\YouTubeQuotaGuard;
use Carbon\Carbon;
use Carbon\CarbonImmutable;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\Group;
use RuntimeException;
use Tests\TestCase;

class Phase2YouTubeSyncAndMilestonesTest extends TestCase
{
    use RefreshDatabase;

    private ContentSyncService $syncService;
    private YouTubePublicAdapter $adapter;
    private YouTubeQuotaGuard $quotaGuard;

    protected function setUp(): void
    {
        parent::setUp();
        Config::set('services.youtube.key', 'AIzaServerSharedKey123456');
        Config::set('intelligence.channel_sync_enabled', true);

        $this->syncService = app(ContentSyncService::class);
        $this->adapter = app(YouTubePublicAdapter::class);
        $this->quotaGuard = app(YouTubeQuotaGuard::class);
    }

    private function makeUser(string $prefix = 'yt', ?string $apiKey = null): User
    {
        return User::create([
            'name'            => ucfirst($prefix) . ' Creator',
            'email'           => $prefix . '_' . uniqid() . '@example.com',
            'password'        => bcrypt('password123'),
            'youtube_api_key' => $apiKey,
        ]);
    }

    private function makeYoutubeConn(User $user, string $channelId = 'UC1234567890123456789012'): PlatformConnection
    {
        return PlatformConnection::create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => $channelId,
            'account_handle'      => '@testchan',
            'account_type'        => 'channel',
            'auth_mode'           => 'public_handle',
            'status'              => 'active',
        ]);
    }

    public function test_1_discovery_pagination_persists_cursor_and_does_not_falsely_mark_backfilled(): void
    {
        Config::set('intelligence.youtube.max_onboarding_pages_per_job', 2);
        $user = $this->makeUser('pag', 'AIzaUserKeyA');
        $conn = $this->makeYoutubeConn($user, 'UCpag00000000000000000001');

        Http::fake(function (HttpRequest $req) {
            $url = $req->url();
            if (str_contains($url, 'playlistItems')) {
                $token = $req->data()['pageToken'] ?? null;
                if ($token === null) {
                    return Http::response([
                        'nextPageToken' => 'PAGE_2',
                        'items'         => [['snippet' => ['resourceId' => ['videoId' => 'v_p1']]]],
                    ], 200);
                }
                if ($token === 'PAGE_2') {
                    return Http::response([
                        'nextPageToken' => 'PAGE_3',
                        'items'         => [['snippet' => ['resourceId' => ['videoId' => 'v_p2']]]],
                    ], 200);
                }

                return Http::response([
                    'items' => [['snippet' => ['resourceId' => ['videoId' => 'v_p3']]]],
                ], 200);
            }

            if (str_contains($url, 'videos')) {
                $id = $req->data()['id'] ?? 'v_p1';

                return Http::response([
                    'items' => [[
                        'id'             => $id,
                        'snippet'        => ['title' => "Video {$id}", 'channelId' => 'UCpag00000000000000000001', 'publishedAt' => '2026-12-01T00:00:00Z'],
                        'contentDetails' => ['duration' => 'PT5M00S'],
                        'statistics'     => ['viewCount' => '100', 'likeCount' => '5', 'commentCount' => '1'],
                    ]],
                ], 200);
            }

            return Http::response([], 404);
        });

        // Job 1 stops after 2 pages -> cursor saved as PAGE_3, catalog_backfilled_at stays NULL
        $res1 = $this->syncService->syncConnection($conn, 'daily', Carbon::parse('2026-12-10T10:00:00Z'));
        $conn->refresh();
        $this->assertSame('partial_chunked', $res1['status']);
        $this->assertSame('PAGE_3', $conn->catalog_next_page_token);
        $this->assertNull($conn->catalog_backfilled_at);
        $this->assertSame('partial_chunked', $conn->catalog_coverage);
        $this->assertDatabaseCount('content_items', 2);

        // Job 2 resumes from PAGE_3, finishes catalog -> marks full_api_v3 & backfilled
        $res2 = $this->syncService->syncConnection($conn, 'daily', Carbon::parse('2026-12-10T10:05:00Z'));
        $conn->refresh();
        $this->assertSame('completed', $res2['status']);
        $this->assertNull($conn->catalog_next_page_token);
        $this->assertNotNull($conn->catalog_backfilled_at);
        $this->assertSame('full_api_v3', $conn->catalog_coverage);
        $this->assertDatabaseCount('content_items', 3);
    }

    public function test_2_rss_fallback_partial_coverage_and_null_metric_preservation(): void
    {
        Config::set('services.youtube.key', '');
        $user = $this->makeUser('rss', null);
        $conn = $this->makeYoutubeConn($user, 'UCrss00000000000000000001');

        $entriesXml = '';
        for ($i = 1; $i <= 18; $i++) {
            $viewsAttr = $i === 1 ? '0' : (string) ($i * 100);
            $entriesXml .= "<entry><yt:videoId>rss_{$i}</yt:videoId><title>RSS Video {$i}</title><published>2026-12-10T00:00:00+00:00</published>"
                . "<media:group><media:community><media:statistics views=\"{$viewsAttr}\"/></media:community></media:group></entry>";
        }
        $xmlBody = '<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/"><title>RSS Feed</title>' . $entriesXml . '</feed>';

        Http::fake(['www.youtube.com/feeds/videos.xml*' => Http::response($xmlBody, 200)]);

        $res = $this->syncService->syncConnection($conn, 'daily', Carbon::parse('2026-12-11T08:00:00Z'));
        $conn->refresh();

        $this->assertSame(15, $res['items_synced']); // Cap at 15 RSS entries
        $this->assertSame('partial_rss_15', $conn->catalog_coverage);
        $this->assertNull($conn->catalog_backfilled_at);

        $first = ContentItem::where('external_id', 'rss_1')->firstOrFail();
        $this->assertSame('unknown', $first->format);
        $this->assertSame(0, $first->latest_views); // true zero views kept as 0
        $this->assertNull($first->latest_likes);    // unavailable likes kept NULL, never coerced to 0
        $this->assertNull($first->latest_comments);
        $this->assertNull($first->duration_sec);
    }

    public function test_3_ssrf_protection_blocks_localhost_private_ips_metadata_and_redirects(): void
    {
        $blocked = [
            'http://127.0.0.1/admin',
            'http://localhost/feed',
            'http://169.254.169.254/latest/meta-data',
            'http://10.0.0.1/channel',
            'http://192.168.1.10/channel',
            'http://[::1]/channel',
            'ftp://youtube.com/@chan',
            'https://evil.example.com/@chan',
        ];

        foreach ($blocked as $badUrl) {
            $threw = false;
            try {
                $this->adapter->assertSafeExternalUrl($badUrl, true);
            } catch (InvalidArgumentException) {
                $threw = true;
            }
            $this->assertTrue($threw, "Failed blocking SSRF URL: {$badUrl}");
        }

        // Redirect target to metadata endpoint must be blocked during @handle probe
        Config::set('services.youtube.key', '');
        Http::fake([
            'www.youtube.com/@redir*' => Http::response('', 302, ['Location' => 'http://169.254.169.254/latest/meta-data']),
        ]);

        $user = $this->makeUser('ssrf');
        $conn = $this->makeYoutubeConn($user);
        $this->expectException(InvalidArgumentException::class);
        $this->adapter->discoverAccount($conn, '@redir');
    }

    public function test_4_unknown_safe_format_classification_and_metadata_ownership_guards(): void
    {
        $postRollout = CarbonImmutable::parse('2025-01-01T00:00:00Z');
        $preRollout = CarbonImmutable::parse('2024-09-01T00:00:00Z');

        $this->assertSame(['format' => 'live', 'is_live_stream' => true], $this->adapter->classifyFormat(40, $postRollout, true));
        $this->assertSame(['format' => 'long', 'is_live_stream' => false], $this->adapter->classifyFormat(190, $postRollout, false));
        $this->assertSame(['format' => 'unknown', 'is_live_stream' => false], $this->adapter->classifyFormat(90, $postRollout, false));
        $this->assertSame(['format' => 'long', 'is_live_stream' => false], $this->adapter->classifyFormat(90, $preRollout, false));
        $this->assertSame(['format' => 'unknown', 'is_live_stream' => false], $this->adapter->classifyFormat(45, $postRollout, false));
        $this->assertSame(['format' => 'unknown', 'is_live_stream' => false], $this->adapter->classifyFormat(null, $postRollout, false));
        $this->assertSame(['format' => 'short', 'is_live_stream' => false], $this->adapter->classifyFormat(45, $postRollout, false, 'SHORTS'));

        // Confirm Phase 2 sync never promotes competitor/null-account item into owned & preserves monotonic metadata
        $user = $this->makeUser('safe', 'AIzaUserSafe');
        $conn = $this->makeYoutubeConn($user, 'UCsafe0000000000000000001');
        $recorder = app(ContentSnapshotRecorder::class);

        $recorder->recordObservation(
            $user,
            ['platform' => 'youtube', 'external_id' => 'ext_safe_1', 'url' => 'https://youtube.com/watch?v=newest', 'title_or_caption' => 'العنوان الأحدث', 'ownership_scope' => 'competitor', 'external_account_id' => null],
            ['source_mode' => 'youtube_data_v3', 'views' => 500],
            Carbon::parse('2026-12-20T12:00:00Z')
        );

        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [[
                    'id'             => 'ext_safe_1',
                    'snippet'        => ['title' => 'عنوان أقدم', 'channelId' => 'UCsafe0000000000000000001', 'publishedAt' => '2026-12-19T12:00:00Z'],
                    'contentDetails' => ['duration' => 'PT200S'],
                    'statistics'     => ['viewCount' => '400'],
                ]],
            ], 200),
            'www.googleapis.com/youtube/v3/playlistItems*' => Http::response(['items' => []], 200),
        ]);
        $conn->update(['catalog_backfilled_at' => Carbon::now()]);

        // Sync older timestamp 10:00 UTC
        $this->syncService->syncConnection($conn, 'early_72h', Carbon::parse('2026-12-20T10:00:00Z'), 'owned');
        $item = ContentItem::where('external_id', 'ext_safe_1')->firstOrFail();
        $this->assertSame('competitor', $item->ownership_scope);
        $this->assertSame('العنوان الأحدث', $item->title_or_caption);
    }

    public function test_5_credential_aware_batching_server_quota_and_cross_user_isolation(): void
    {
        $userA = $this->makeUser('credA', 'AIzaPersonalKeyAAAA');
        $userB = $this->makeUser('credB', 'AIzaPersonalKeyBBBB');
        $userC = $this->makeUser('srvC', null); // uses shared server:default
        $userD = $this->makeUser('srvD', null); // uses shared server:default

        $connA = $this->makeYoutubeConn($userA, 'UCcredA000000000000000001');
        $connB = $this->makeYoutubeConn($userB, 'UCcredB000000000000000001');
        $connC = $this->makeYoutubeConn($userC, 'UCsrvC0000000000000000001');
        $connD = $this->makeYoutubeConn($userD, 'UCsrvD0000000000000000001');

        $pub = Carbon::parse('2026-12-10T00:00:00Z');
        $now = $pub->copy()->addHours(23)->addMinutes(45); // eligible for 24h scan!

        foreach ([[$userA, $connA, 'vid_a'], [$userB, $connB, 'vid_b'], [$userC, $connC, 'vid_c'], [$userD, $connD, 'vid_d']] as [$u, $c, $vid]) {
            ContentItem::create([
                'user_id'                => $u->id,
                'platform_connection_id' => $c->id,
                'platform'               => 'youtube',
                'ownership_scope'        => 'owned',
                'discovery_source'       => 'youtube_data_v3',
                'external_account_id'    => $c->external_account_id,
                'format'                 => 'unknown',
                'external_id'            => $vid,
                'url'                    => "https://youtube.com/watch?v={$vid}",
                'title_or_caption'       => "Title {$vid}",
                'published_at'           => $pub,
            ]);
        }

        $channelMap = [
            'vid_a' => 'UCcredA000000000000000001',
            'vid_b' => 'UCcredB000000000000000001',
            'vid_c' => 'UCsrvC0000000000000000001',
            'vid_d' => 'UCsrvD0000000000000000001',
        ];
        $capturedRequests = [];
        Http::fake(function (HttpRequest $req) use (&$capturedRequests, $pub, $channelMap) {
            $capturedRequests[] = [
                'key' => $req->data()['key'] ?? '',
                'ids' => explode(',', (string) ($req->data()['id'] ?? '')),
            ];

            $items = [];
            foreach (explode(',', (string) ($req->data()['id'] ?? '')) as $id) {
                $items[] = [
                    'id'             => $id,
                    'snippet'        => ['title' => "Title {$id}", 'channelId' => $channelMap[$id] ?? null, 'publishedAt' => $pub->toIso8601String()],
                    'contentDetails' => ['duration' => 'PT200S'],
                    'statistics'     => ['viewCount' => '777', 'likeCount' => '20', 'commentCount' => '2'],
                ];
            }

            return Http::response(['items' => $items], 200);
        });

        $scanRes = $this->syncService->scanAndDispatchDueMilestones($now, false);
        $this->assertSame(3, $scanRes['batches_dispatched']); // userA, userB, server:default (C+D shared)
        $this->assertCount(3, $capturedRequests);

        foreach ($capturedRequests as $reqInfo) {
            if ($reqInfo['key'] === 'AIzaPersonalKeyAAAA') {
                $this->assertSame(['vid_a'], $reqInfo['ids']);
            } elseif ($reqInfo['key'] === 'AIzaPersonalKeyBBBB') {
                $this->assertSame(['vid_b'], $reqInfo['ids']);
            } elseif ($reqInfo['key'] === 'AIzaServerSharedKey123456') {
                $this->assertEqualsCanonicalizing(['vid_c', 'vid_d'], $reqInfo['ids']);
            }
        }

        // Verify demultiplexed snapshots landed cleanly inside respective owning user rows
        $this->assertSame(777, ContentItem::where('user_id', $userC->id)->where('external_id', 'vid_c')->firstOrFail()->latest_views);
        $this->assertSame(777, ContentItem::where('user_id', $userD->id)->where('external_id', 'vid_d')->firstOrFail()->latest_views);
    }

    public function test_6_milestone_windows_opportunistic_capture_terminal_scanner_and_refinement(): void
    {
        $user = $this->makeUser('win', 'AIzaWinKey');
        $conn = $this->makeYoutubeConn($user, 'UCwin00000000000000000001');
        $conn->update(['catalog_backfilled_at' => Carbon::now()]);

        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        // Upload exists at 22h -> before scanner trigger (23h30m), periodic 08:00/20:00 captures 24h opportunistically!
        $item = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_win',
            'url'                    => 'https://youtube.com/watch?v=vid_win',
            'title_or_caption'       => 'Window Test',
            'published_at'           => $pub,
        ]);

        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [[
                    'id'             => 'vid_win',
                    'snippet'        => ['title' => 'Window Test', 'channelId' => 'UCwin00000000000000000001', 'publishedAt' => $pub->toIso8601String()],
                    'contentDetails' => ['duration' => 'PT220S'],
                    'statistics'     => ['viewCount' => '1500'],
                ]],
            ], 200),
            'www.googleapis.com/youtube/v3/playlistItems*' => Http::response(['items' => []], 200),
        ]);

        // At 22h00m (inside 20h..28h), hourly scanner MUST NOT trigger before 23h30m
        $earlyScan = $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(22), false);
        $this->assertSame(0, $earlyScan['claims_count']);

        // Opportunistic periodic sync at 23h00m captures 24h milestone and marks state='captured'
        $this->syncService->syncConnection($conn, 'early_72h', $pub->copy()->addHours(23));
        $item->refresh();
        $this->assertSame('captured', $item->milestone_states_json['youtube_data_v3:24h']['state']);

        // Subsequent hourly scanner at 23h45m MUST see terminal 'captured' and make 0 additional API calls
        $httpCountBefore = 0;
        $this->resetHttpFake();
        Http::fake(function () use (&$httpCountBefore) {
            $httpCountBefore++;
            return Http::response(['items' => []], 200);
        });
        $terminalScan = $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(23)->addMinutes(45), false);
        $this->assertSame(0, $terminalScan['claims_count']);
        $this->assertSame(0, $httpCountBefore);

        // Opportunistic later periodic call at 23h55m DOES refine existing 24h snapshot (300s beats 3600s)
        $this->resetHttpFake();
        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [[
                    'id'             => 'vid_win',
                    'snippet'        => ['title' => 'Window Test', 'channelId' => 'UCwin00000000000000000001', 'publishedAt' => $pub->toIso8601String()],
                    'contentDetails' => ['duration' => 'PT220S'],
                    'statistics'     => ['viewCount' => '1850'],
                ]],
            ], 200),
        ]);
        $this->syncService->syncConnection($conn, 'early_72h', $pub->copy()->addHours(23)->addMinutes(55));
        $ms24 = ContentMetricSnapshot::where('content_item_id', $item->id)
            ->where('idempotency_key', 'milestone:youtube_data_v3:24h')
            ->firstOrFail();
        $this->assertSame(300, $ms24->target_offset_sec);
        $this->assertSame(1850, $ms24->views);
    }

    public function test_7_retry_state_machine_max_3_retries_404_permanent_and_expired_missed(): void
    {
        $user = $this->makeUser('retry', 'AIzaRetryKey');
        $conn = $this->makeYoutubeConn($user, 'UCret00000000000000000001');
        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        $itemTransient = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_500',
            'url'                    => 'https://youtube.com/watch?v=vid_500',
            'title_or_caption'       => 'Transient 500',
            'published_at'           => $pub,
        ]);

        Http::fake(['www.googleapis.com/youtube/v3/videos*' => Http::response(['error' => 'server'], 500)]);

        $originalQueue = config('queue.default');
        Config::set('queue.default', 'sync');
        try {
            $tBase = $pub->copy()->addHours(23)->addMinutes(40);
            // Primary attempt -> fails -> retrying +60s
            $this->syncService->scanAndDispatchDueMilestones($tBase, false);
            $s1 = $itemTransient->fresh()->milestone_states_json['youtube_data_v3:24h'];
            $this->assertSame('retrying', $s1['state']);
            $this->assertSame(1, $s1['attempts']);

            // Before +60s -> scanner skips
            $skip = $this->syncService->scanAndDispatchDueMilestones($tBase->copy()->addSeconds(30), false);
            $this->assertSame(0, $skip['claims_count']);

            // Retry 1 (+61s) -> backoff 300s; Retry 2 (+362s) -> backoff 900s; Retry 3 (+1263s) -> failed_permanent
            $this->syncService->scanAndDispatchDueMilestones($tBase->copy()->addSeconds(61), false);
            $this->assertSame('retrying', $itemTransient->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
            $this->assertSame(2, $itemTransient->fresh()->milestone_states_json['youtube_data_v3:24h']['attempts']);

            $this->syncService->scanAndDispatchDueMilestones($tBase->copy()->addSeconds(362), false);
            $this->assertSame('retrying', $itemTransient->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
            $this->assertSame(3, $itemTransient->fresh()->milestone_states_json['youtube_data_v3:24h']['attempts']);

            $this->syncService->scanAndDispatchDueMilestones($tBase->copy()->addSeconds(1263), false);
            $final = $itemTransient->fresh()->milestone_states_json['youtube_data_v3:24h'];
            $this->assertSame('failed_permanent', $final['state']);
            $this->assertSame(4, $final['attempts']);

            // Next scan skips failed_permanent
            $afterPerm = $this->syncService->scanAndDispatchDueMilestones($tBase->copy()->addMinutes(30), false);
            $this->assertSame(0, $afterPerm['claims_count']);
        } finally {
            Config::set('queue.default', $originalQueue);
        }

        // Verify QueueFake captures delayed ScanDueMilestonesJob cleanly on async path
        Queue::fake();
        $itemQueued = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_qf',
            'url'                    => 'https://youtube.com/watch?v=vid_qf',
            'title_or_caption'       => 'Queue Fake',
            'published_at'           => $pub,
        ]);
        $itemQueued->update([
            'milestone_states_json' => [
                'youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'tok-qf-1'],
            ],
        ]);
        $this->syncService->executeClaimedMilestoneBatch(
            $this->quotaGuard->resolveCredentialScope($conn)['principal'],
            $conn->id,
            [['item_id' => $itemQueued->id, 'external_id' => 'vid_qf', 'lease_token' => 'tok-qf-1', 'labels' => ['24h']]],
            $tBase
        );
        Queue::assertPushed(ScanDueMilestonesJob::class);

        // Missing video (absent from 200 OK items[]) -> immediate failed_permanent & expired beyond 28h -> expired_missed
        $item404 = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_404',
            'url'                    => 'https://youtube.com/watch?v=vid_404',
            'title_or_caption'       => 'Deleted Vid',
            'published_at'           => $pub,
        ]);
        $this->resetHttpFake();
        Http::fake(['www.googleapis.com/youtube/v3/videos*' => Http::response(['items' => []], 200)]);
        $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(23)->addMinutes(50), false);
        $this->assertSame('failed_permanent', $item404->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);

        // Past 28h window transitions uncaptured 24h to expired_missed without fabricating snapshots
        $itemExpired = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_exp',
            'url'                    => 'https://youtube.com/watch?v=vid_exp',
            'title_or_caption'       => 'Expired Vid',
            'published_at'           => $pub,
        ]);
        $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(29), false);
        $this->assertSame('expired_missed', $itemExpired->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame(0, ContentMetricSnapshot::where('content_item_id', $itemExpired->id)->count());
    }

    public function test_8_quota_cooldown_isolation_and_pacific_time_dst_reset(): void
    {
        // Winter PST (UTC-8): Dec 30 2026 10:00 PST (18:00 UTC) -> resets Dec 31 08:00 UTC
        $pstNow = Carbon::parse('2026-12-30T18:00:00Z');
        $this->assertSame('2026-12-31T08:00:00+00:00', $this->quotaGuard->nextQuotaResetUtc($pstNow)->toIso8601String());

        // Summer PDT (UTC-7): July 15 2026 10:00 PDT (17:00 UTC) -> resets July 16 07:00 UTC
        $pdtNow = Carbon::parse('2026-07-15T17:00:00Z');
        $this->assertSame('2026-07-16T07:00:00+00:00', $this->quotaGuard->nextQuotaResetUtc($pdtNow)->toIso8601String());

        // Server key quotaExceeded cooldown does NOT block user-key connection and preserves item attempts
        $srvUser = $this->makeUser('srvQ', null);
        $personalUser = $this->makeUser('perQ', 'AIzaUserQuotaFine');
        $srvConn = $this->makeYoutubeConn($srvUser, 'UCsrvQ0000000000000000001');
        $perConn = $this->makeYoutubeConn($personalUser, 'UCperQ0000000000000000001');

        $pub = Carbon::parse('2026-12-01T00:00:00Z');
        $itemSrv = ContentItem::create([
            'user_id' => $srvUser->id, 'platform_connection_id' => $srvConn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $srvConn->external_account_id,
            'format' => 'long', 'external_id' => 'vid_sq', 'url' => 'u', 'title_or_caption' => 'SQ', 'published_at' => $pub,
        ]);

        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'error' => ['errors' => [['reason' => 'quotaExceeded']]],
            ], 403),
        ]);

        $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(23)->addMinutes(45), false);
        $srvState = $itemSrv->fresh()->milestone_states_json['youtube_data_v3:24h'];
        $this->assertSame('due', $srvState['state']);
        $this->assertSame(0, $srvState['attempts']); // quota error NEVER consumed item retries

        $this->assertFalse($this->quotaGuard->canSpend($this->quotaGuard->resolveCredentialScope($srvConn), 1, $srvConn));
        $this->assertTrue($this->quotaGuard->canSpend($this->quotaGuard->resolveCredentialScope($perConn), 1, $perConn));

        // Server budget cap (8500) stops server background spend while personal key remains allowed
        $srvScope = $this->quotaGuard->resolveCredentialScope($srvConn);
        Cache::flush();
        $this->quotaGuard->recordSpent($srvScope, 8500);
        $this->assertFalse($this->quotaGuard->canSpend($srvScope, 1, $srvConn));
    }

    public function test_9_fencing_token_rejection_lock_refresh_failure_atomic_json_merge_and_queue_validation(): void
    {
        // Queue timeout hierarchy validation
        Config::set('queue.connections.database.retry_after', 45); // violates 60 < 45
        try {
            $this->quotaGuard->assertSafeRuntimeConfiguration('database');
            $this->fail('Expected unsafe queue retry_after to throw RuntimeException.');
        } catch (RuntimeException) {
            $this->assertTrue(true);
        }
        Config::set('queue.connections.database.retry_after', 90);

        // Stale fencing token rejected; sibling milestone keys preserved atomically
        $user = $this->makeUser('fence', 'AIzaFenceKey');
        $conn = $this->makeYoutubeConn($user, 'UCfnc00000000000000000001');
        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        $item = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $conn->external_account_id,
            'format' => 'long', 'external_id' => 'vid_fence', 'url' => 'https://youtube.com/watch?v=vid_fence',
            'title_or_caption' => 'Fence Test', 'published_at' => $pub,
            'milestone_states_json' => [
                'youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'current-valid-token'],
                'youtube_data_v3:48h' => ['state' => 'captured', 'attempts' => 1, 'captured_at' => '2026-12-03T00:00:00Z'],
            ],
        ]);

        // Stale worker attempts execution with an old lease token -> rejected cleanly without touching DB or calling YouTube
        $httpCalled = false;
        Http::fake(function () use (&$httpCalled) {
            $httpCalled = true;
            return Http::response(['items' => []], 200);
        });
        $staleRes = $this->syncService->executeClaimedMilestoneBatch(
            $this->quotaGuard->resolveCredentialScope($conn)['principal'],
            $conn->id,
            [['item_id' => $item->id, 'external_id' => 'vid_fence', 'lease_token' => 'stale-old-token', 'labels' => ['24h']]],
            $pub->copy()->addHours(24)
        );
        $this->assertSame('stale_claims_rejected', $staleRes['status']);
        $this->assertFalse($httpCalled);

        // Lock refresh loss simulation: force lock->refresh() = false and prove batch aborts BEFORE any YouTube HTTP call
        $failingLock = new class implements \Illuminate\Contracts\Cache\Lock {
            public bool $released = false;
            public function get($callback = null) { return true; }
            public function block($seconds, $callback = null) { return true; }
            public function release(): bool { $this->released = true; return true; }
            public function owner(): string { return 'test-owner'; }
            public function forceRelease(): void {}
            public function refresh($seconds = null): bool { return false; }
        };
        $originalCache = Cache::getFacadeRoot();
        Cache::swap(new class($originalCache, $failingLock) {
            public function __construct(private object $inner, private \Illuminate\Contracts\Cache\Lock $failingLock) {}

            public function lock(string $name, int $seconds = 0, ?string $owner = null): \Illuminate\Contracts\Cache\Lock
            {
                return $this->failingLock;
            }

            public function __call(string $method, array $args): mixed
            {
                return $this->inner->{$method}(...$args);
            }
        });

        $refreshFailed = false;
        try {
            $this->syncService->executeClaimedMilestoneBatch(
                $this->quotaGuard->resolveCredentialScope($conn)['principal'],
                $conn->id,
                [['item_id' => $item->id, 'external_id' => 'vid_fence', 'lease_token' => 'current-valid-token', 'labels' => ['24h']]],
                $pub->copy()->addHours(24)
            );
        } catch (RuntimeException $e) {
            $refreshFailed = str_contains($e->getMessage(), 'Lock lease refresh failed');
        } finally {
            Cache::swap($originalCache);
        }

        $this->assertTrue($refreshFailed, 'Expected lock refresh failure to abort before API execution.');
        $this->assertTrue($failingLock->released, 'Expected lock release even after refresh failure.');
        $this->assertFalse($httpCalled, 'Expected 0 YouTube HTTP requests when lock refresh fails.');

        // Valid fenced execution succeeds and atomically preserves sibling milestone state
        $this->resetHttpFake();
        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [[
                    'id' => 'vid_fence',
                    'snippet' => ['title' => 'Fence Test', 'channelId' => 'UCfnc00000000000000000001', 'publishedAt' => $pub->toIso8601String()],
                    'contentDetails' => ['duration' => 'PT200S'],
                    'statistics' => ['viewCount' => '999'],
                ]],
            ], 200),
        ]);
        $okRes = $this->syncService->executeClaimedMilestoneBatch(
            $this->quotaGuard->resolveCredentialScope($conn)['principal'],
            $conn->id,
            [['item_id' => $item->id, 'external_id' => 'vid_fence', 'lease_token' => 'current-valid-token', 'labels' => ['24h']]],
            $pub->copy()->addHours(24)
        );
        $this->assertSame('completed', $okRes['status']);
        $this->assertSame(1, $okRes['captured']);
        $states = $item->fresh()->milestone_states_json;
        $this->assertSame('captured', $states['youtube_data_v3:24h']['state']);
        $this->assertSame('captured', $states['youtube_data_v3:48h']['state']); // sibling preserved!
    }

    public function test_10_scheduler_commands_manual_sync_ownership_and_job_serialization(): void
    {
        Queue::fake();
        $userA = $this->makeUser('schedA', 'AIzaSchedA');
        $userB = $this->makeUser('schedB');
        $connA = $this->makeYoutubeConn($userA, 'UCschedA00000000000000001');

        // Scheduler registration verified
        $events = collect(app(Schedule::class)->events())->map(fn ($e) => $e->command)->implode(' ');
        $this->assertStringContainsString('intelligence:sync-active-channels', $events);
        $this->assertStringContainsString('intelligence:sync-early-window', $events);
        $this->assertStringContainsString('intelligence:scan-milestones', $events);

        // Artisan dispatch command pushes SyncPlatformContentJob
        Artisan::call('intelligence:sync-active-channels');
        Queue::assertPushed(SyncPlatformContentJob::class, fn ($job) => $job->connectionId === $connA->id && $job->expectedUserId === $userA->id);

        // Manual sync enforces cross-user rejection and 300s cooldown
        $denied = false;
        try {
            $this->syncService->syncConnectionManual($userB->id, $connA->id);
        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException) {
            $denied = true;
        }
        $this->assertTrue($denied);

        $t0 = Carbon::parse('2026-12-20T12:00:00Z');
        Http::fake([
            'www.googleapis.com/youtube/v3/playlistItems*' => Http::response(['items' => []], 200),
        ]);
        $connA->update(['catalog_backfilled_at' => $t0]);
        $this->syncService->syncConnectionManual($userA->id, $connA->id, $t0);

        $this->expectException(RuntimeException::class);
        $this->syncService->syncConnectionManual($userA->id, $connA->id, $t0->copy()->addSeconds(60));
    }

    public function test_11_phase2_migrations_roll_back_cleanly_on_sqlite(): void
    {
        $paths = [
            'database/migrations/2026_12_31_100002_add_milestone_state_columns_to_content_items_table.php',
            'database/migrations/2026_12_31_100001_add_sync_cursor_columns_to_platform_connections_table.php',
        ];

        foreach ($paths as $path) {
            $m = require base_path($path);
            $m->down();
        }

        $this->assertFalse(Schema::hasColumns('content_items', ['milestone_states_json', 'is_live_stream']));
        $this->assertFalse(Schema::hasColumns('platform_connections', ['catalog_backfilled_at', 'catalog_coverage', 'catalog_next_page_token', 'last_quota_blocked_until']));

        foreach (array_reverse($paths) as $path) {
            $m = require base_path($path);
            $m->up();
        }

        $this->assertTrue(Schema::hasColumns('content_items', ['milestone_states_json', 'is_live_stream']));
        $this->assertTrue(Schema::hasColumns('platform_connections', ['catalog_backfilled_at', 'catalog_coverage', 'catalog_next_page_token', 'last_quota_blocked_until']));
    }

    public function test_12_kill_switch_blocks_scheduled_manual_queued_and_delayed_jobs(): void
    {
        Queue::fake();
        $user = $this->makeUser('ks', 'AIzaKillSwitchKey');
        $conn = $this->makeYoutubeConn($user, 'UCkill0000000000000000001');
        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        $item = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_ks',
            'url'                    => 'https://youtube.com/watch?v=vid_ks',
            'title_or_caption'       => 'Kill Switch Test',
            'published_at'           => $pub,
            'milestone_states_json'  => [
                'youtube_data_v3:24h' => [
                    'state'           => 'in_flight',
                    'attempts'        => 1,
                    'lease_token'     => 'ks-lease-tok',
                    'in_flight_until' => $pub->copy()->addHours(25)->toIso8601String(),
                ],
            ],
        ]);

        $httpCalls = 0;
        Http::fake(function () use (&$httpCalls) {
            $httpCalls++;
            return Http::response(['items' => []], 200);
        });

        Config::set('intelligence.channel_sync_enabled', false);

        // 1. Scheduled commands dispatch zero jobs
        Artisan::call('intelligence:sync-active-channels');
        Artisan::call('intelligence:sync-early-window');
        Artisan::call('intelligence:scan-milestones');
        Queue::assertNothingPushed();

        // 2. Manual CLI command aborts with exit code 1 and 0 HTTP requests
        $exitCode = Artisan::call('intelligence:sync-connection', ['id' => $conn->id]);
        $this->assertSame(1, $exitCode);

        // 3. Direct service methods block when disabled
        $this->assertSame('disabled', $this->syncService->syncConnection($conn)['status']);
        $this->assertSame('disabled', $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(24), false)['status']);

        $manualBlocked = false;
        try {
            $this->syncService->syncConnectionManual($user->id, $conn->id);
        } catch (RuntimeException $e) {
            $manualBlocked = $e->getCode() === 503;
        }
        $this->assertTrue($manualBlocked);

        // 4. Already-queued SyncPlatformContentJob stops safely
        (new SyncPlatformContentJob($conn->id, $user->id, 'daily', 'owned'))->handle($this->syncService);

        // 5. Already-dispatched / delayed ScanDueMilestonesJob stops safely AND releases in-flight claim back to due
        $scope = $this->quotaGuard->resolveCredentialScope($conn);
        $delayedClaim = [['item_id' => $item->id, 'external_id' => 'vid_ks', 'lease_token' => 'ks-lease-tok', 'labels' => ['24h']]];
        (new ScanDueMilestonesJob($scope['principal'], $conn->id, $delayedClaim))->handle($this->syncService);

        $state = $item->fresh()->milestone_states_json['youtube_data_v3:24h'];
        $this->assertSame('due', $state['state']);
        $this->assertNull($state['lease_token']);
        $this->assertSame(0, $state['attempts']);
        $this->assertSame(0, $httpCalls);
    }

    public function test_13_connection_exception_redacts_api_key_and_credentials(): void
    {
        $secretKey = 'AIzaSuperSecretLeakedKey999';
        $user = $this->makeUser('redact', $secretKey);
        $conn = $this->makeYoutubeConn($user, 'UCredct000000000000000001');
        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        $item = ContentItem::create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_secret',
            'url'                    => 'https://youtube.com/watch?v=vid_secret',
            'title_or_caption'       => 'Secret Leak Test',
            'published_at'           => $pub,
        ]);

        Http::fake(function () use ($secretKey) {
            throw new \Illuminate\Http\Client\ConnectionException(
                "cURL error 28: Operation timed out for https://www.googleapis.com/youtube/v3/videos?part=snippet&id=vid_secret&key={$secretKey}"
            );
        });

        // Direct adapter exception redacts secret and strips previous secret-bearing exception
        try {
            $this->adapter->discoverAccount($conn, 'UCredct000000000000000001');
            $this->fail('Expected RuntimeException on simulated ConnectionException.');
        } catch (RuntimeException $e) {
            $this->assertStringContainsString('Transient YouTube API connection failure', $e->getMessage());
            $this->assertStringContainsString('[REDACTED]', $e->getMessage());
            $this->assertStringNotContainsString($secretKey, $e->getMessage());
            $this->assertNull($e->getPrevious());
        }

        // Batch milestone failure stores redacted error only in milestone_states_json
        $this->syncService->scanAndDispatchDueMilestones($pub->copy()->addHours(23)->addMinutes(45), false);
        $state = $item->fresh()->milestone_states_json['youtube_data_v3:24h'];
        $this->assertContains($state['state'], ['retrying', 'in_flight']);
        $this->assertStringNotContainsString($secretKey, (string) ($state['last_error'] ?? ''));
        $this->assertStringContainsString('[REDACTED]', (string) ($state['last_error'] ?? ''));
    }

    public function test_14_captured_state_requires_actual_snapshot_inactive_anchor_and_sibling_isolation(): void
    {
        $userC = $this->makeUser('isoC', null);
        $userD = $this->makeUser('isoD', null);
        $connC = $this->makeYoutubeConn($userC, 'UCisoC0000000000000000001');
        $connD = $this->makeYoutubeConn($userD, 'UCisoD0000000000000000001');
        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        // A. Stale-window execution past 28h MUST NOT mark 'captured' when 0 snapshots exist
        $lateItem = ContentItem::create([
            'user_id'                => $userD->id,
            'platform_connection_id' => $connD->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $connD->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_late',
            'url'                    => 'https://youtube.com/watch?v=vid_late',
            'title_or_caption'       => 'Late Execution',
            'published_at'           => $pub,
            'milestone_states_json'  => [
                'youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'tok-late'],
            ],
        ]);

        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [[
                    'id'             => 'vid_late',
                    'snippet'        => ['title' => 'Late Execution', 'channelId' => $connD->external_account_id, 'publishedAt' => $pub->toIso8601String()],
                    'contentDetails' => ['duration' => 'PT200S'],
                    'statistics'     => ['viewCount' => '999'],
                ]],
            ], 200),
        ]);

        $lateRes = $this->syncService->executeClaimedMilestoneBatch(
            'server:default',
            $connD->id,
            [['item_id' => $lateItem->id, 'external_id' => 'vid_late', 'lease_token' => 'tok-late', 'labels' => ['24h']]],
            $pub->copy()->addHours(28)->addMinutes(10)
        );
        $this->assertSame(0, $lateRes['captured']);
        $this->assertSame(1, $lateRes['expired']);
        $this->assertSame('expired_missed', $lateItem->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame(0, ContentMetricSnapshot::where('content_item_id', $lateItem->id)->where('milestone_label', '24h')->count());

        // B. Inactive anchor releases other active tenant claims back to 'due' cleanly
        $connC->update(['status' => 'paused']);
        $itemDAnchor = ContentItem::create([
            'user_id'                => $userD->id,
            'platform_connection_id' => $connD->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $connD->external_account_id,
            'format'                 => 'long',
            'external_id'            => 'vid_anchor_rel',
            'url'                    => 'https://youtube.com/watch?v=vid_anchor_rel',
            'title_or_caption'       => 'Sibling Release',
            'published_at'           => $pub,
            'milestone_states_json'  => [
                'youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'tok-anch-1'],
            ],
        ]);

        $anchorRes = $this->syncService->executeClaimedMilestoneBatch(
            'server:default',
            $connC->id,
            [['item_id' => $itemDAnchor->id, 'external_id' => 'vid_anchor_rel', 'lease_token' => 'tok-anch-1', 'labels' => ['24h']]],
            $pub->copy()->addHours(24)
        );
        $this->assertSame('inactive_connection', $anchorRes['status']);
        $relState = $itemDAnchor->fresh()->milestone_states_json['youtube_data_v3:24h'];
        $this->assertSame('due', $relState['state']);
        $this->assertNull($relState['lease_token']);

        // C. Corrupted/mismatched middle item does NOT roll back valid siblings in the same batch
        $this->resetHttpFake();
        $itemValid1 = ContentItem::create([
            'user_id' => $userD->id, 'platform_connection_id' => $connD->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $connD->external_account_id,
            'format' => 'long', 'external_id' => 'vid_ok_1', 'url' => 'https://youtube.com/watch?v=vid_ok_1',
            'title_or_caption' => 'OK 1', 'published_at' => $pub,
            'milestone_states_json' => ['youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'tok-ok-1']],
        ]);
        $itemBad2 = ContentItem::create([
            'user_id' => $userD->id, 'platform_connection_id' => $connD->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $connD->external_account_id,
            'format' => 'long', 'external_id' => 'vid_bad_2', 'url' => 'https://youtube.com/watch?v=vid_bad_2',
            'title_or_caption' => 'Bad 2', 'published_at' => $pub,
            'milestone_states_json' => ['youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'tok-bad-2']],
        ]);
        $itemValid3 = ContentItem::create([
            'user_id' => $userD->id, 'platform_connection_id' => $connD->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $connD->external_account_id,
            'format' => 'long', 'external_id' => 'vid_ok_3', 'url' => 'https://youtube.com/watch?v=vid_ok_3',
            'title_or_caption' => 'OK 3', 'published_at' => $pub,
            'milestone_states_json' => ['youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'tok-ok-3']],
        ]);

        Http::fake([
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [
                    ['id' => 'vid_ok_1', 'snippet' => ['title' => 'OK 1', 'channelId' => $connD->external_account_id, 'publishedAt' => $pub->toIso8601String()], 'contentDetails' => ['duration' => 'PT200S'], 'statistics' => ['viewCount' => '111']],
                    // Return mismatched external_account_id for vid_bad_2 to trigger validation exception inside recorder
                    ['id' => 'vid_bad_2', 'snippet' => ['title' => 'Bad 2', 'channelId' => 'UCwrongChannel999999999999', 'publishedAt' => $pub->toIso8601String()], 'contentDetails' => ['duration' => 'PT200S'], 'statistics' => ['viewCount' => '222']],
                    ['id' => 'vid_ok_3', 'snippet' => ['title' => 'OK 3', 'channelId' => $connD->external_account_id, 'publishedAt' => $pub->toIso8601String()], 'contentDetails' => ['duration' => 'PT200S'], 'statistics' => ['viewCount' => '333']],
                ],
            ], 200),
        ]);

        $batchRes = $this->syncService->executeClaimedMilestoneBatch(
            'server:default',
            $connD->id,
            [
                ['item_id' => $itemValid1->id, 'external_id' => 'vid_ok_1', 'lease_token' => 'tok-ok-1', 'labels' => ['24h']],
                ['item_id' => $itemBad2->id, 'external_id' => 'vid_bad_2', 'lease_token' => 'tok-bad-2', 'labels' => ['24h']],
                ['item_id' => $itemValid3->id, 'external_id' => 'vid_ok_3', 'lease_token' => 'tok-ok-3', 'labels' => ['24h']],
            ],
            $pub->copy()->addHours(24)
        );
        $this->assertSame(2, $batchRes['captured']);
        $this->assertSame(1, $batchRes['failed_items']);
        $this->assertSame('captured', $itemValid1->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame('failed_permanent', $itemBad2->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame('captured', $itemValid3->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame(1, ContentMetricSnapshot::where('content_item_id', $itemValid1->id)->count());
        $this->assertSame(1, ContentMetricSnapshot::where('content_item_id', $itemValid3->id)->count());
    }

    public function test_15_atomic_quota_increments_dst_expiration_and_driver_safety(): void
    {
        $originalDefault = config('cache.default');
        Config::set('cache.default', 'database');
        Cache::forgetDriver('database');

        try {
            $serverScope = ['principal' => 'server:default', 'source_type' => 'server_key'];
            $userScope = ['principal' => 'user:99:abcdef', 'source_type' => 'user_key'];
            $summerNow = Carbon::parse('2026-07-15T18:00:00Z'); // PDT -> resets 2026-07-16T07:00:00Z (46800s TTL)

            // Concurrent initialization & atomic increments on DatabaseStore must not lose or reset counts
            $this->assertSame(1, $this->quotaGuard->recordSpent($serverScope, 1, $summerNow));
            $this->assertSame(6, $this->quotaGuard->recordSpent($serverScope, 5, $summerNow));
            $this->assertSame(10, $this->quotaGuard->recordSpent($serverScope, 4, $summerNow));
            $this->assertSame(10, $this->quotaGuard->getDailySpent('server:default', $summerNow));

            // User principal counter remains completely independent
            $this->assertSame(3, $this->quotaGuard->recordSpent($userScope, 3, $summerNow));
            $this->assertSame(10, $this->quotaGuard->getDailySpent('server:default', $summerNow));

            // Verify cache table row expiration aligns with next Pacific midnight (July PDT = 07:00 UTC)
            $key = 'yt_quota_spent:server:default:' . $this->quotaGuard->currentQuotaDatePt($summerNow);
            $prefix = (string) config('cache.prefix', '');
            $row = \Illuminate\Support\Facades\DB::table('cache')->where('key', $prefix . $key)->first();
            $this->assertNotNull($row);
            $expectedDelta = $this->quotaGuard->nextQuotaResetUtc($summerNow)->getTimestamp() - $summerNow->getTimestamp();
            $actualDelta = (int) $row->expiration - time();
            $this->assertLessThanOrEqual(5, abs($expectedDelta - $actualDelta));

            // Non-atomic drivers (null / file) MUST fail safely rather than silently undercounting quota
            foreach (['null', 'file'] as $unsafeDriver) {
                Config::set('cache.default', $unsafeDriver);
                Cache::forgetDriver($unsafeDriver);
                $failedSafely = false;
                try {
                    $this->quotaGuard->recordSpent($serverScope, 1, $summerNow);
                } catch (RuntimeException $e) {
                    $failedSafely = str_contains($e->getMessage(), 'cannot guarantee atomic');
                }
                $this->assertTrue($failedSafely, "Expected {$unsafeDriver} driver to fail safely on atomic quota spend.");
            }
        } finally {
            Config::set('cache.default', $originalDefault);
            Cache::forgetDriver(['database', 'null', 'file']);
        }
    }

    public function test_16_bounded_expiration_scan_excludes_young_and_terminal_items(): void
    {
        $user = $this->makeUser('exp');
        $conn = $this->makeYoutubeConn($user, 'UCexp00000000000000000001');
        $now = Carbon::parse('2026-12-20T12:00:00Z');

        // 1. Young video (<28h): irrelevant, must remain untouched
        $young = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $conn->external_account_id,
            'format' => 'long', 'external_id' => 'vid_yng', 'url' => 'https://youtube.com/watch?v=vid_yng',
            'title_or_caption' => 'Young', 'published_at' => $now->copy()->subHours(10),
        ]);

        // 2. Terminal 30h video (24h already captured): must remain untouched
        $terminal = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $conn->external_account_id,
            'format' => 'long', 'external_id' => 'vid_term', 'url' => 'https://youtube.com/watch?v=vid_term',
            'title_or_caption' => 'Terminal', 'published_at' => $now->copy()->subHours(30),
            'milestone_states_json' => ['youtube_data_v3:24h' => ['state' => 'captured', 'attempts' => 1]],
        ]);

        // 3. Overdue 30h video with NO 24h snapshot -> expires to expired_missed
        $overdueNoSnap = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $conn->external_account_id,
            'format' => 'long', 'external_id' => 'vid_od_nosnap', 'url' => 'https://youtube.com/watch?v=vid_od_nosnap',
            'title_or_caption' => 'Overdue No Snap', 'published_at' => $now->copy()->subHours(30),
        ]);

        // 4. Overdue 30h video with existing 24h snapshot in DB -> reconciles to 'captured', not 'expired_missed'
        $overdueWithSnap = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'external_account_id' => $conn->external_account_id,
            'format' => 'long', 'external_id' => 'vid_od_snap', 'url' => 'https://youtube.com/watch?v=vid_od_snap',
            'title_or_caption' => 'Overdue With Snap', 'published_at' => $now->copy()->subHours(30),
        ]);
        ContentMetricSnapshot::create([
            'content_item_id' => $overdueWithSnap->id,
            'snapshot_type' => 'milestone',
            'milestone_label' => '24h',
            'target_offset_sec' => 0,
            'idempotency_key' => 'milestone:youtube_data_v3:24h',
            'source_mode' => 'youtube_data_v3',
            'metric_schema_version' => 'v1',
            'seconds_since_publish' => 86400,
            'captured_at' => $now->copy()->subHours(6),
            'views' => 500,
        ]);

        Http::fake(['www.googleapis.com/youtube/v3/videos*' => Http::response(['items' => []], 200)]);
        $res = $this->syncService->scanAndDispatchDueMilestones($now, false);

        $this->assertSame(1, $res['expired_marked']);
        $this->assertNull($young->fresh()->milestone_states_json);
        $this->assertSame('captured', $terminal->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame('expired_missed', $overdueNoSnap->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
        $this->assertSame('captured', $overdueWithSnap->fresh()->milestone_states_json['youtube_data_v3:24h']['state']);
    }

    #[Group('mysql')]
    public function test_mysql_concurrent_milestone_state_merge_and_fencing(): void
    {
        $driver = (string) config('database.default');
        if (!in_array($driver, ['mysql', 'mariadb'], true)) {
            $this->markTestSkipped('Isolated MySQL/MariaDB database required for concurrent milestone state locking test.');
        }

        $database = (string) config("database.connections.{$driver}.database", '');
        if ($database === '' || !app()->environment('testing')) {
            $this->fail('MySQL concurrency test requires explicit APP_ENV=testing and non-empty isolated DB_DATABASE.');
        }

        $dotEnvPath = base_path('.env');
        if (is_file($dotEnvPath) && preg_match('/^DB_DATABASE=(.+)$/m', (string) file_get_contents($dotEnvPath), $m)) {
            $dotEnvDb = trim(trim($m[1]), "\"'");
            if ($dotEnvDb !== '' && $database === $dotEnvDb && !str_contains(strtolower($database), 'test')) {
                $this->fail("MySQL concurrency test aborted: resolved database '{$database}' matches application .env database.");
            }
        }

        $connConfig = config("database.connections.{$driver}", []);
        Config::set('database.connections.mysql_committed', $connConfig);
        \Illuminate\Support\Facades\DB::purge('mysql_committed');

        $unique = uniqid();
        $user = User::on('mysql_committed')->create([
            'name'            => 'MySQL P2',
            'email'           => "mysql_p2_{$unique}@example.com",
            'password'        => bcrypt('password123'),
            'youtube_api_key' => 'AIzaMysqlFence',
        ]);
        $conn = PlatformConnection::on('mysql_committed')->create([
            'user_id'             => $user->id,
            'platform'            => 'youtube',
            'external_account_id' => "UCmysqlP2{$unique}",
            'account_handle'      => "@mysqlp2_{$unique}",
            'account_name'        => 'MySQL P2 Channel',
            'auth_mode'           => 'public_handle',
            'status'              => 'active',
        ]);
        $pub = Carbon::parse('2026-12-01T00:00:00Z');

        $item = ContentItem::on('mysql_committed')->create([
            'user_id'                => $user->id,
            'platform_connection_id' => $conn->id,
            'platform'               => 'youtube',
            'ownership_scope'        => 'owned',
            'discovery_source'       => 'youtube_data_v3',
            'external_account_id'    => $conn->external_account_id,
            'format'                 => 'long',
            'external_id'            => "vid_mysql_p2_{$unique}",
            'url'                    => "https://youtube.com/watch?v=vid_mysql_p2_{$unique}",
            'title_or_caption'       => 'MySQL Phase 2 Concurrent Test',
            'published_at'           => $pub,
            'milestone_states_json'  => [
                'youtube_data_v3:24h' => ['state' => 'in_flight', 'attempts' => 1, 'lease_token' => 'mysql-token-24h'],
                'youtube_data_v3:48h' => ['state' => 'captured', 'attempts' => 1, 'captured_at' => '2026-12-03T00:00:00Z'],
            ],
        ]);

        $childEnv = array_filter([
            'PATH'                            => getenv('PATH') ?: null,
            'SystemRoot'                      => getenv('SystemRoot') ?: null,
            'TEMP'                            => getenv('TEMP') ?: null,
            'TMP'                             => getenv('TMP') ?: null,
            'APP_ENV'                         => 'testing',
            'APP_KEY'                         => (string) config('app.key'),
            'DB_CONNECTION'                   => $driver,
            'DB_HOST'                         => (string) ($connConfig['host'] ?? '127.0.0.1'),
            'DB_PORT'                         => (string) ($connConfig['port'] ?? '3306'),
            'DB_DATABASE'                     => $database,
            'DB_USERNAME'                     => (string) ($connConfig['username'] ?? ''),
            'DB_PASSWORD'                     => (string) ($connConfig['password'] ?? ''),
            'CACHE_STORE'                     => 'database',
            'QUEUE_CONNECTION'                => 'database',
            'INTELLIGENCE_CHANNEL_SYNC_ENABLED' => 'true',
        ], fn ($v) => $v !== null);

        $quotaTestNow = Carbon::parse('2026-12-15T18:00:00Z');
        $quotaCacheKey = 'yt_quota_spent:server:default:' . $this->quotaGuard->currentQuotaDatePt($quotaTestNow);
        $cachePrefix = (string) config('cache.prefix', '');

        try {
            \Illuminate\Support\Facades\DB::connection('mysql_committed')
                ->table('cache')
                ->where('key', $cachePrefix . $quotaCacheKey)
                ->delete();

            $workers = [
                // Worker 0: valid lease_token captures 24h via atomic row-locked JSON merge
                sprintf(
                    'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); '
                    . 'if ((string) config("database.connections." . config("database.default") . ".database") !== %s) { exit(2); } '
                    . 'Illuminate\Support\Facades\Http::fake(["www.googleapis.com/youtube/v3/videos*" => Illuminate\Support\Facades\Http::response(["items" => [["id" => %s, "snippet" => ["title" => "MySQL Phase 2", "channelId" => %s, "publishedAt" => %s], "contentDetails" => ["duration" => "PT200S"], "statistics" => ["viewCount" => "4200"]]]], 200)]); '
                    . '$svc = app(%s::class); $guard = app(%s::class); $conn = %s::with("user")->findOrFail(%d); $scope = $guard->resolveCredentialScope($conn); '
                    . '$res = $svc->executeClaimedMilestoneBatch($scope["principal"], $conn->id, [["item_id" => %d, "external_id" => %s, "lease_token" => "mysql-token-24h", "labels" => ["24h"]]], %s::parse("2026-12-02T00:00:00Z")); '
                    . 'if (($res["status"] ?? "") !== "completed" || ($res["captured"] ?? 0) !== 1) { fwrite(STDERR, json_encode($res)); exit(4); }',
                    var_export($database, true),
                    var_export($item->external_id, true),
                    var_export($conn->external_account_id, true),
                    var_export($pub->toIso8601String(), true),
                    ContentSyncService::class,
                    YouTubeQuotaGuard::class,
                    PlatformConnection::class,
                    $conn->id,
                    $item->id,
                    var_export($item->external_id, true),
                    Carbon::class
                ),
                // Worker 1: stale lease_token MUST be rejected without mutating 24h or sibling 48h
                sprintf(
                    'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); '
                    . 'if ((string) config("database.connections." . config("database.default") . ".database") !== %s) { exit(2); } '
                    . '$svc = app(%s::class); $guard = app(%s::class); $conn = %s::with("user")->findOrFail(%d); $scope = $guard->resolveCredentialScope($conn); '
                    . '$res = $svc->executeClaimedMilestoneBatch($scope["principal"], $conn->id, [["item_id" => %d, "external_id" => %s, "lease_token" => "stale-mysql-token", "labels" => ["24h"]]], %s::parse("2026-12-02T00:00:00Z")); '
                    . 'if (($res["status"] ?? "") !== "stale_claims_rejected") { fwrite(STDERR, json_encode($res)); exit(3); }',
                    var_export($database, true),
                    ContentSyncService::class,
                    YouTubeQuotaGuard::class,
                    PlatformConnection::class,
                    $conn->id,
                    $item->id,
                    var_export($item->external_id, true),
                    Carbon::class
                ),
            ];

            // Workers 2..5: 4 parallel processes concurrently incrementing shared server:default quota on MySQL DatabaseStore
            for ($q = 0; $q < 4; $q++) {
                $workers[] = sprintf(
                    'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); '
                    . 'if ((string) config("database.connections." . config("database.default") . ".database") !== %s) { exit(2); } '
                    . '$guard = app(%s::class); '
                    . '$guard->recordSpent(["principal" => "server:default", "source_type" => "server_key"], 5, %s::parse("2026-12-15T18:00:00Z"));',
                    var_export($database, true),
                    YouTubeQuotaGuard::class,
                    Carbon::class
                );
            }

            $procs = [];
            foreach ($workers as $idx => $script) {
                $proc = proc_open([PHP_BINARY, '-r', $script], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, base_path(), $childEnv);
                $this->assertIsResource($proc, "Failed starting MySQL worker {$idx}");
                fclose($pipes[0]);
                $procs[] = ['proc' => $proc, 'out' => $pipes[1], 'err' => $pipes[2]];
            }

            foreach ($procs as $i => $p) {
                $out = stream_get_contents($p['out']);
                $err = stream_get_contents($p['err']);
                fclose($p['out']);
                fclose($p['err']);
                $this->assertSame(0, proc_close($p['proc']), "MySQL worker {$i} failed: {$err} {$out}");
            }

            $reloadedItem = ContentItem::on('mysql_committed')->findOrFail($item->id);
            $states = $reloadedItem->milestone_states_json;
            $this->assertSame('captured', $states['youtube_data_v3:24h']['state']);
            $this->assertSame('captured', $states['youtube_data_v3:48h']['state']);
            $this->assertSame(
                1,
                ContentMetricSnapshot::on('mysql_committed')
                    ->where('content_item_id', $item->id)
                    ->where('idempotency_key', 'milestone:youtube_data_v3:24h')
                    ->count()
            );

            // All 4 parallel workers (+5 each) MUST sum to exact 20 with zero lost updates on MySQL
            $rawQuotaRow = \Illuminate\Support\Facades\DB::connection('mysql_committed')
                ->table('cache')
                ->where('key', $cachePrefix . $quotaCacheKey)
                ->first();
            $this->assertNotNull($rawQuotaRow);
            $this->assertSame(20, (int) unserialize($rawQuotaRow->value));
        } finally {
            \Illuminate\Support\Facades\DB::connection('mysql_committed')
                ->table('cache')
                ->where('key', $cachePrefix . $quotaCacheKey)
                ->delete();
            ContentMetricSnapshot::on('mysql_committed')->where('content_item_id', $item->id)->delete();
            $item->delete();
            $conn->delete();
            $user->delete();
            \Illuminate\Support\Facades\DB::purge('mysql_committed');
        }
    }

    private function resetHttpFake(): void
    {
        Http::swap(new \Illuminate\Http\Client\Factory());
    }
}
