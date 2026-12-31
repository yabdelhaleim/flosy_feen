<?php

namespace Tests\Feature;

use App\Models\ActiveAdOpportunity;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentMetricSnapshotArchive;
use App\Models\ContentRecommendation;
use App\Models\CreatorIntelligenceProfile;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\ContentStudioService;
use App\Services\Intelligence\Adapters\MetaInstagramAdapter;
use App\Services\Intelligence\BestTimePredictorService;
use App\Services\Intelligence\ContentStrategyPlanner;
use App\Services\Intelligence\OAuthStateManager;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class AuditRemediationRegressionTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_active_ads_brief_enforces_admin_role_mass_assignment_safety_and_https_url(): void
    {
        Config::set('intelligence.active_ads_enabled', true);

        // Attempt mass-assignment privilege escalation -> is_admin must remain false
        $regular = User::create([
            'name'     => 'Normal',
            'email'    => 'norm_' . uniqid() . '@example.com',
            'password' => bcrypt('pass'),
            'is_admin' => true,
        ]);
        $this->assertFalse((bool) $regular->fresh()->is_admin);

        Sanctum::actingAs($regular);
        $this->postJson('/api/intelligence/active-ads/brief', [
            'brand_name'      => 'FakeSponsor',
            'vertical_slug'   => 'tech_saas',
            'campaign_title'  => 'Unauthorized Brief',
            'min_p25_views'   => 100,
            'required_tier'   => 'nano',
            'payout_display'  => '100',
            'destination_url' => 'https://example.com',
            'expires_at'      => Carbon::now('UTC')->addDays(5)->toIso8601String(),
        ])->assertStatus(403);

        // Grant admin via non-fillable forceFill -> blocks localhost/non-https URLs, allows valid https brief
        $regular->forceFill(['is_admin' => true])->save();

        $this->postJson('/api/intelligence/active-ads/brief', [
            'brand_name'      => 'Sponsor',
            'vertical_slug'   => 'tech_saas',
            'campaign_title'  => 'SSRF Attempt',
            'min_p25_views'   => 100,
            'required_tier'   => 'nano',
            'payout_display'  => '100',
            'destination_url' => 'http://127.0.0.1/admin',
            'expires_at'      => Carbon::now('UTC')->addDays(5)->toIso8601String(),
        ])->assertStatus(422);

        $this->postJson('/api/intelligence/active-ads/brief', [
            'brand_name'      => 'VerifiedPartner',
            'vertical_slug'   => 'tech_saas',
            'campaign_title'  => 'Trusted Brief',
            'min_p25_views'   => 100,
            'required_tier'   => 'nano',
            'payout_display'  => '2,000 ج.م',
            'destination_url' => 'https://partner.example.com/offer',
            'expires_at'      => Carbon::now('UTC')->addDays(5)->toIso8601String(),
        ])->assertStatus(201);

        $this->assertDatabaseHas('active_ad_opportunities', ['campaign_title' => 'Trusted Brief']);
    }

    public function test_2_meta_oauth_callback_verifies_authoritative_account_id_and_rejects_spoofing(): void
    {
        Config::set('intelligence.platforms.instagram_enabled', true);
        Config::set('services.meta.app_id', 'meta-app-1');
        Config::set('services.meta.app_secret', 'meta-secret-1');

        $user = User::create(['name' => 'MetaU', 'email' => 'meta_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $stateMgr = app(OAuthStateManager::class);

        Http::fake([
            'graph.facebook.com/v21.0/oauth/access_token*' => Http::response(['access_token' => 'fb_tok_live'], 200),
            'graph.facebook.com/v21.0/me/accounts*' => Http::response([
                'data' => [[
                    'id'                        => 'page_999',
                    'name'                      => 'Creator Page',
                    'instagram_business_account' => [
                        'id'       => 'ig_verified_777',
                        'username' => 'creator_ig',
                        'name'     => 'Creator IG',
                    ],
                ]],
            ], 200),
        ]);

        // Spoofed external_account_id MUST be rejected (422)
        $badState = $stateMgr->issueState($user->id, 'instagram');
        $this->getJson("/api/oauth/platforms/instagram/callback?code=c1&state={$badState}&external_account_id=attacker_id_999")
            ->assertStatus(422);

        // Without client override -> resolves authoritative IG Business ID from Graph API (never 'me')
        $okState = $stateMgr->issueState($user->id, 'instagram');
        $res = $this->getJson("/api/oauth/platforms/instagram/callback?code=c2&state={$okState}")
            ->assertStatus(200);

        $this->assertSame('ig_verified_777', $res->json('data.external_account_id'));
        $this->assertSame('@creator_ig', $res->json('data.account_handle'));
    }

    public function test_3_account_deletion_purges_archived_snapshots_and_channel_studio_redacts_api_keys(): void
    {
        $user = User::create([
            'name' => 'DelU', 'email' => 'del_' . uniqid() . '@example.com',
            'password' => bcrypt('pass'), 'youtube_api_key' => 'AIzaSecretLeakCheck999',
        ]);
        $item = ContentItem::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
            'discovery_source' => 'youtube_data_v3', 'format' => 'long',
            'external_id' => 'del_1', 'url' => 'https://youtube.com/watch?v=del_1', 'title_or_caption' => 'Del Vid',
        ]);
        ContentMetricSnapshotArchive::create([
            'original_snapshot_id'  => 99999,
            'content_item_id'       => $item->id,
            'snapshot_type'         => 'periodic',
            'source_mode'           => 'youtube_reporting_a1',
            'metric_schema_version' => 'v1_reporting_reach',
            'idempotency_key'       => 'periodic:youtube_reporting_a1:2025-01-01-00',
            'captured_at'           => Carbon::now('UTC')->subDays(120),
            'archived_at'           => Carbon::now('UTC'),
        ]);

        // Studio ConnectionException must redact key=AIzaSecretLeakCheck999
        Http::fake(function () {
            throw new ConnectionException('cURL error 28: https://www.googleapis.com/youtube/v3/channels?key=AIzaSecretLeakCheck999&id=UC1234567890123456789012');
        });
        try {
            app(ContentStudioService::class)->analyzeChannel($user, 'UC1234567890123456789012');
            $this->fail('Expected RuntimeException on ConnectionException');
        } catch (RuntimeException $e) {
            $this->assertStringNotContainsString('AIzaSecretLeakCheck999', $e->getMessage());
            $this->assertStringContainsString('[REDACTED]', $e->getMessage());
        }

        // Account deletion removes archived rows as well
        Sanctum::actingAs($user);
        $this->deleteJson('/api/account', ['confirmation' => 'احذف'])->assertStatus(200);
        $this->assertSame(0, ContentMetricSnapshotArchive::where('content_item_id', $item->id)->count());
    }

    public function test_4_closed_loop_planner_excludes_competitor_history_applies_preferences_and_topic_format_predictors(): void
    {
        Config::set('intelligence.predictors_enabled', true);
        Config::set('intelligence.platforms.instagram_enabled', true);

        $user = User::create(['name' => 'LoopU', 'email' => 'loop_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);

        // Competitor video with exact same topic MUST NOT cause creator duplicate filtering
        ContentItem::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'competitor',
            'discovery_source' => 'youtube_data_v3', 'format' => 'long',
            'external_id' => 'comp_1', 'url' => 'https://youtube.com/watch?v=comp_1',
            'title_or_caption' => '5 أخطاء بتدمر نتائجك في القهوة المختصة — وقفها فوراً!',
            'published_at' => Carbon::now('UTC')->subDays(2), 'latest_views' => 50000,
        ]);

        // Seed calibrated funnel weights + creator preference rejecting how_to_tutorial & accepting case_study_experiment
        CreatorIntelligenceProfile::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'format' => 'all',
            'calibrated_weights_json' => [
                'title_hook_weight' => 0.70,
                'topic_weight'      => 1.15,
                'retention_weight'  => 1.0,
                'bottleneck'        => 'packaging_title_hook',
            ],
        ]);
        ContentRecommendation::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'target_format' => 'long',
            'topic_label' => 'البرمجة', 'angle_tag' => 'case_study_experiment', 'status' => 'saved',
        ]);
        ContentRecommendation::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'target_format' => 'long',
            'topic_label' => 'التصوير', 'angle_tag' => 'how_to_tutorial', 'status' => 'rejected', 'rejection_reason' => 'not_my_style',
        ]);

        $res = app(ContentStrategyPlanner::class)->buildStrategyBriefs(
            $user,
            'القهوة المختصة',
            ['تحميص', 'إسبريسو'],
            ['القهوة المختصة في البيت', 'أدوات القهوة المختصة'],
            [],
            [['views' => 12000, 'channel_subs' => 1000, 'published_at' => Carbon::now()->subDays(3)->toDateString()]],
            'all'
        );

        // Competitor video did NOT block 'mistakes_warning'
        $angles = array_column($res['strategy_briefs'], 'angle_tag');
        $this->assertContains('mistakes_warning', $angles);
        // Preferred 'case_study_experiment' ranks above penalized 'how_to_tutorial'
        $this->assertGreaterThan(
            array_search('case_study_experiment', $angles, true),
            array_search('how_to_tutorial', $angles, true)
        );
        $this->assertArrayHasKey('brief_rank_score', $res['strategy_briefs'][0]);

        // Populate 16 owned videos (8 long ~900 views, 8 short ~15000 views) with clear topic lift for Phase 9 predictors
        for ($i = 0; $i < 16; $i++) {
            $isShort = ($i % 2 === 0);
            ContentItem::create([
                'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
                'discovery_source' => 'youtube_data_v3', 'format' => $isShort ? 'short' : 'long',
                'external_id' => "p9_tf_{$i}", 'url' => "https://youtube.com/watch?v=p9_tf_{$i}",
                'title_or_caption' => $isShort ? "بايثون سريع {$i}" : "مراجعة عامة {$i}",
                'published_at' => Carbon::now('UTC')->subDays(20 - $i),
                'latest_views' => $isShort ? (14000 + $i * 50) : (850 + $i * 10),
            ]);
        }

        $preds = app(BestTimePredictorService::class)->predictForUser($user->id);
        $this->assertSame('active', $preds['topic_prediction']['status']);
        $this->assertSame('active', $preds['format_prediction']['status']);
        $this->assertSame('short', $preds['format_prediction']['best_format']);

        // Multi-platform paginated sync uses cursor cleanly
        $igConn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'instagram', 'external_account_id' => 'ig_pag_1',
            'auth_mode' => 'oauth', 'access_token' => 'ig_tok', 'status' => 'active',
        ]);
        Http::fake([
            'graph.facebook.com/v21.0/ig_pag_1/media*' => function ($req) {
                $after = $req->data()['after'] ?? null;
                if ($after === null) {
                    return Http::response([
                        'data'   => [['id' => 'm1', 'caption' => 'Post 1', 'media_type' => 'VIDEO', 'media_product_type' => 'REELS', 'timestamp' => '2026-12-20T10:00:00Z']],
                        'paging' => ['cursors' => ['after' => 'CUR_2'], 'next' => 'https://graph.facebook.com/next'],
                    ], 200);
                }

                return Http::response([
                    'data' => [['id' => 'm2', 'caption' => 'Post 2', 'media_type' => 'IMAGE', 'timestamp' => '2026-12-21T10:00:00Z']],
                ], 200);
            },
            'graph.facebook.com/v21.0/*/insights*' => Http::response(['data' => [['name' => 'views', 'values' => [['value' => 1200]]]]], 200),
        ]);

        $this->assertSame(0, Artisan::call('intelligence:sync-multi-platform'));
        $this->assertSame('full_graph_api', $igConn->fresh()->catalog_coverage);
        $this->assertNotNull($igConn->fresh()->catalog_backfilled_at);
        $this->assertSame(2, ContentItem::where('platform_connection_id', $igConn->id)->count());

        // Schema remediation migration rolls back & re-applies cleanly
        $m = require base_path('database/migrations/2026_12_31_700001_audit_remediation_schema_fixes.php');
        ContentMetricSnapshotArchive::query()->delete();
        $m->down();
        $this->assertFalse(Schema::hasColumn('users', 'is_admin'));
        $m->up();
        $this->assertTrue(Schema::hasColumn('users', 'is_admin'));
    }
}
