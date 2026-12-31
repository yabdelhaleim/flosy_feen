<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\Adapters\MetaFacebookAdapter;
use App\Services\Intelligence\Adapters\MetaInstagramAdapter;
use App\Services\Intelligence\Adapters\TikTokAdapter;
use App\Services\Intelligence\CrossPlatformProfilerService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase7MultiPlatformTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_facebook_rejects_deprecated_post_impressions_and_uses_post_media_view(): void
    {
        Config::set('intelligence.platforms.facebook_enabled', true);
        $fb = app(MetaFacebookAdapter::class);

        $threw = false;
        try {
            $fb->assertValidInsightMetrics('post_impressions,post_impressions_unique');
        } catch (InvalidArgumentException) {
            $threw = true;
        }
        $this->assertTrue($threw, 'Deprecated post_impressions MUST be rejected.');

        $user = User::create(['name' => 'FB', 'email' => 'fb_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'facebook', 'external_account_id' => 'page_123',
            'auth_mode' => 'oauth', 'access_token' => 'fb-token', 'status' => 'active',
        ]);

        $capturedInsightMetrics = [];
        Http::fake([
            'graph.facebook.com/v21.0/page_123/posts*' => Http::response([
                'data' => [[
                    'id'            => 'fb_post_1',
                    'message'       => 'شرح خطة المحتوى بالـVANTA',
                    'permalink_url' => 'https://facebook.com/page_123/posts/1',
                    'created_time'  => Carbon::now('UTC')->subDays(3)->toIso8601String(),
                    'shares'        => ['count' => 14],
                    'likes'         => ['summary' => ['total_count' => 95]],
                    'comments'      => ['summary' => ['total_count' => 12]],
                    'attachments'   => ['data' => [['type' => 'video_inline']]],
                ]],
            ], 200),
            'graph.facebook.com/v21.0/fb_post_1/insights*' => function ($req) use (&$capturedInsightMetrics) {
                $capturedInsightMetrics[] = $req->data()['metric'] ?? '';

                return Http::response([
                    'data' => [
                        ['name' => 'post_media_view', 'values' => [['value' => 6400]]],
                        ['name' => 'post_total_media_view_unique', 'values' => [['value' => 4800]]],
                    ],
                ], 200);
            },
        ]);

        $synced = $fb->syncConnection($conn);
        $this->assertSame(1, $synced);
        $this->assertSame(['post_media_view,post_total_media_view_unique'], $capturedInsightMetrics);

        $snap = ContentMetricSnapshot::where('source_mode', 'facebook_graph')->firstOrFail();
        $this->assertSame(6400, $snap->views);
        $this->assertSame(4800, $snap->unique_reach);
        $this->assertSame(14, $snap->shares);
    }

    public function test_2_tiktok_tolerates_denied_optional_stats_scope_and_persists_video_list(): void
    {
        Config::set('intelligence.platforms.tiktok_enabled', true);
        $tt = app(TikTokAdapter::class);

        $user = User::create(['name' => 'TT', 'email' => 'tt_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'tiktok', 'external_account_id' => 'open_tt_1',
            'auth_mode' => 'oauth', 'access_token' => 'tt-token', 'status' => 'active',
        ]);

        Http::fake([
            'open.tiktokapis.com/v2/user/info/*' => function ($req) {
                if (str_contains((string) ($req->data()['fields'] ?? ''), 'follower_count')) {
                    return Http::response(['error' => ['code' => 'scope_not_authorized']], 403);
                }

                return Http::response(['data' => ['user' => ['open_id' => 'open_tt_1', 'username' => 'creator_eg', 'display_name' => 'Creator']]], 200);
            },
            'open.tiktokapis.com/v2/video/list/*' => Http::response([
                'data' => [
                    'videos' => [[
                        'id'          => 'tt_v1',
                        'title'       => 'نصيحة برمجة سريعة',
                        'duration'    => 35,
                        'create_time' => Carbon::now('UTC')->subDays(2)->getTimestamp(),
                        'share_url'   => 'https://tiktok.com/@creator_eg/video/tt_v1',
                        'view_count'  => 55000,
                        'like_count'  => 3100,
                        'comment_count' => 110,
                        'share_count' => 95,
                    ]],
                    'has_more' => false,
                ],
            ], 200),
        ]);

        // Must NOT throw when user.info.stats returns 403!
        $synced = $tt->syncConnection($conn);
        $this->assertSame(1, $synced);

        $item = ContentItem::where('platform', 'tiktok')->where('external_id', 'tt_v1')->firstOrFail();
        $this->assertSame('short', $item->format);
        $this->assertSame(55000, $item->latest_views);
        $snap = ContentMetricSnapshot::where('content_item_id', $item->id)->firstOrFail();
        $this->assertNull($snap->impressions);
    }

    public function test_3_instagram_adapter_and_cross_platform_z_bucket_never_mix_raw_views(): void
    {
        Config::set('intelligence.platforms.instagram_enabled', true);
        $ig = app(MetaInstagramAdapter::class);

        $user = User::create(['name' => 'XP', 'email' => 'xp_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $igConn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'instagram', 'external_account_id' => 'ig_biz_1',
            'auth_mode' => 'oauth', 'access_token' => 'ig-token', 'status' => 'active',
        ]);

        Http::fake([
            'graph.facebook.com/v21.0/ig_biz_1/media*' => Http::response([
                'data' => [[
                    'id'                 => 'ig_m1',
                    'caption'            => 'تنظيم الوقت بالـVANTA',
                    'media_type'         => 'VIDEO',
                    'media_product_type' => 'REELS',
                    'permalink'          => 'https://instagram.com/reel/ig_m1',
                    'timestamp'          => Carbon::now('UTC')->subDays(4)->toIso8601String(),
                    'like_count'         => 400,
                    'comments_count'     => 25,
                ]],
            ], 200),
            'graph.facebook.com/v21.0/ig_m1/insights*' => Http::response([
                'data' => [
                    ['name' => 'views', 'values' => [['value' => 12000]]],
                    ['name' => 'reach', 'values' => [['value' => 9800]]],
                    ['name' => 'saved', 'values' => [['value' => 140]]],
                ],
            ], 200),
        ]);

        $this->assertSame(1, $ig->syncConnection($igConn));

        // Seed YouTube Long items (~3,000 views) + TikTok Short items (~60,000 views)
        foreach ([2800, 3000, 3200] as $k => $v) {
            ContentItem::create([
                'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
                'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => "yt_l_{$k}", 'url' => "https://youtube.com/watch?v=yt_l_{$k}",
                'title_or_caption' => "تنظيم الوقت {$k}", 'published_at' => Carbon::now()->subDays(10 + $k), 'latest_views' => $v,
            ]);
        }
        foreach ([55000, 60000, 65000] as $k => $v) {
            ContentItem::create([
                'user_id' => $user->id, 'platform' => 'tiktok', 'ownership_scope' => 'owned',
                'discovery_source' => 'tiktok_display', 'format' => 'short',
                'external_id' => "tt_s_{$k}", 'url' => "https://tiktok.com/@u/video/tt_s_{$k}",
                'title_or_caption' => "تنظيم الوقت {$k}", 'published_at' => Carbon::now()->subDays(5 + $k), 'latest_views' => $v,
            ]);
        }

        $profile = app(CrossPlatformProfilerService::class)->buildProfile($user->id);

        // Invariant: raw cross-platform average is strictly NULL; buckets stay separated
        $this->assertNull($profile['cross_platform_raw_average']);
        $byBucket = collect($profile['buckets'])->keyBy('bucket');
        $this->assertSame(3000.0, (float) $byBucket['youtube:long']['median_views']);
        $this->assertSame(60000.0, (float) $byBucket['tiktok:short']['median_views']);
        $this->assertSame('yt_views', $byBucket['youtube:long']['metric_semantics']);
        $this->assertSame('tiktok_video_views', $byBucket['tiktok:short']['metric_semantics']);
        $this->assertSame('ig_views_and_reach', $byBucket['instagram:reel']['metric_semantics']);
    }

    public function test_4_per_platform_kill_switches_and_oauth_disconnect(): void
    {
        $user = User::create(['name' => 'KSP', 'email' => 'ksp_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        Config::set('intelligence.platforms.instagram_enabled', false);
        Config::set('intelligence.platforms.facebook_enabled', false);
        Config::set('intelligence.platforms.tiktok_enabled', false);

        $this->getJson('/api/oauth/platforms/instagram/connect')->assertStatus(403);
        $this->getJson('/api/oauth/platforms/facebook/connect')->assertStatus(403);
        $this->getJson('/api/oauth/platforms/tiktok/connect')->assertStatus(403);

        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'instagram', 'external_account_id' => 'ig_disc_1',
            'auth_mode' => 'oauth', 'access_token' => 'tok', 'status' => 'active',
        ]);
        $this->postJson('/api/oauth/platforms/instagram/disconnect', ['connection_id' => $conn->id])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'disconnected');
    }
}
