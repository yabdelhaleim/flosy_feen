<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\ContentRecommendation;
use App\Models\Goal;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\ContentStrategyPlanner;
use App\Services\Intelligence\OpportunityScoringService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase4OpportunityAndLedgerTest extends TestCase
{
    use RefreshDatabase;

    private OpportunityScoringService $scoring;
    private ContentStrategyPlanner $planner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->scoring = app(OpportunityScoringService::class);
        $this->planner = app(ContentStrategyPlanner::class);
    }

    public function test_1_demand_gate_forces_zero_when_demand_absent_and_caps_free_feeds_confidence(): void
    {
        // Even with viral breakout market videos, 0 Autocomplete/Trends demand MUST yield Opportunity = 0.0
        $marketVideos = [
            ['views' => 500000, 'channel_subs' => 1000, 'published_at' => Carbon::now()->subDays(5)->toDateString()],
            ['views' => 250000, 'channel_subs' => 1200, 'published_at' => Carbon::now()->subDays(10)->toDateString()],
        ];
        $gated = $this->scoring->scoreOpportunity('موضوع عشوائي نادر', [], [], $marketVideos, []);
        $this->assertTrue($gated['demand_gated']);
        $this->assertSame(0.0, $gated['opportunity_score']);

        // Free-feeds mode (with Autocomplete suggestions, 0 API videos) degrades gracefully and caps confidence <= 45
        $free = $this->scoring->scoreOpportunity(
            'البرمجة',
            ['برمجة للمبتدئين', 'برمجة مواقع', 'برمجة بايثون', 'برمجة تطبيقات', 'برمجة ألعاب'],
            [],
            [],
            []
        );
        $this->assertFalse($free['demand_gated']);
        $this->assertSame('free_feeds', $free['mode']);
        $this->assertGreaterThan(0.0, $free['opportunity_score']);
        $this->assertLessThanOrEqual(45, $free['confidence_score']);
        $this->assertNotEmpty($free['reasons']);
    }

    public function test_2_time_decayed_channel_topic_affinity_requires_min_sample_and_decays_older_hits(): void
    {
        $user = User::create(['name' => 'Aff', 'email' => 'aff_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'external_account_id' => 'UCaff000000000000000001',
            'auth_mode' => 'public_handle', 'status' => 'active',
        ]);

        // Fewer than 10 items -> ineligible
        for ($i = 0; $i < 6; $i++) {
            ContentItem::create([
                'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
                'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => "aff_low_{$i}", 'url' => "https://youtube.com/watch?v=aff_low_{$i}",
                'title_or_caption' => "فلوج عام {$i}", 'published_at' => Carbon::now()->subDays($i + 10), 'latest_views' => 900 + ($i * 100),
            ]);
        }
        $low = $this->scoring->computeChannelTopicAffinity($user->id, 'البرمجة', 'youtube', 'long');
        $this->assertFalse($low['eligible']);
        $this->assertNull($low['affinity']);

        // Add 5 more items (>= 10 total) where recent البرمجة hits outperform baseline -> positive affinity
        for ($i = 6; $i < 11; $i++) {
            ContentItem::create([
                'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
                'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => "aff_ok_{$i}", 'url' => "https://youtube.com/watch?v=aff_ok_{$i}",
                'title_or_caption' => $i >= 8 ? "البرمجة للمبتدئين {$i}" : "موضوع يومي {$i}",
                'published_at' => Carbon::now()->subDays($i - 4),
                'latest_views' => $i >= 8 ? 18000 : 800,
            ]);
        }
        $ok = $this->scoring->computeChannelTopicAffinity($user->id, 'البرمجة', 'youtube', 'long');
        $this->assertTrue($ok['eligible']);
        $this->assertGreaterThan(0.0, $ok['affinity']);
    }

    public function test_3_strategy_planner_filters_duplicates_keeps_fresh_angles_and_uses_historical_duration(): void
    {
        $user = User::create(['name' => 'Plan', 'email' => 'plan_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'external_account_id' => 'UCplan000000000000000001',
            'auth_mode' => 'public_handle', 'status' => 'active',
        ]);

        // Historical duration preference: 5-8m (420s) massively outperforms 1-5m (180s)
        foreach ([
            ['id' => 'd1', 'title' => 'إزاي تبدأ في البرمجة وبايثون من الصفر في 2026', 'sec' => 420, 'views' => 9000],
            ['id' => 'd2', 'title' => 'شرح Laravel المتقدم', 'sec' => 430, 'views' => 8500],
            ['id' => 'd3', 'title' => 'روتين يومي سريع', 'sec' => 180, 'views' => 600],
            ['id' => 'd4', 'title' => 'فلوج صباحي في القاهرة', 'sec' => 190, 'views' => 700],
            ['id' => 'd5', 'title' => 'تصوير الموبايل بالاضاءة الطبيعية', 'sec' => 185, 'views' => 650],
            ['id' => 'd6', 'title' => 'تنظيم المكتب ومعدات الصوت', 'sec' => 195, 'views' => 720],
        ] as $row) {
            ContentItem::create([
                'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
                'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => $row['id'], 'url' => "https://youtube.com/watch?v={$row['id']}",
                'title_or_caption' => $row['title'], 'duration_sec' => $row['sec'],
                'published_at' => Carbon::now()->subDays(10), 'latest_views' => $row['views'],
            ]);
        }

        // Also mark mistakes_warning as already rejected in ledger -> both how_to_tutorial & mistakes_warning filtered as duplicate!
        ContentRecommendation::create([
            'user_id'       => $user->id,
            'platform'      => 'youtube',
            'target_format' => 'long',
            'topic_label'   => 'البرمجة',
            'edited_title'  => '5 أخطاء بتدمر نتائجك في البرمجة — وقفها فوراً!',
            'angle_tag'     => 'mistakes_warning',
            'status'        => 'rejected',
        ]);

        $res = $this->planner->buildStrategyBriefs(
            $user,
            'البرمجة',
            ['مشاريع', 'بايثون'],
            ['البرمجة للمبتدئين', 'البرمجة من الصفر', 'تعلم البرمجة', 'أخطاء البرمجة', 'تطبيقات البرمجة'],
            [],
            [['views' => 25000, 'channel_subs' => 1000, 'published_at' => Carbon::now()->subDays(3)->toDateString()]],
            'all'
        );

        $this->assertGreaterThanOrEqual(2, $res['filtered_duplicates_count']);
        $angles = array_column($res['strategy_briefs'], 'angle_tag');
        $this->assertNotContains('how_to_tutorial', $angles);
        $this->assertNotContains('mistakes_warning', $angles);
        $this->assertContains('case_study_experiment', $angles);
        $this->assertSame('5-8m', $res['strategy_briefs'][0]['duration_bucket']);
        $this->assertContains($res['strategy_briefs'][0]['novelty_status'], ['fresh_angle', 'novel']);
    }

    public function test_4_recommendation_ledger_lifecycle_save_reject_convert_to_goal_and_idor_isolation(): void
    {
        $userA = User::create(['name' => 'RecA', 'email' => 'reca_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $userB = User::create(['name' => 'RecB', 'email' => 'recb_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $connB = PlatformConnection::create([
            'user_id' => $userB->id, 'platform' => 'youtube', 'external_account_id' => 'UCrecB000000000000000001',
            'auth_mode' => 'public_handle', 'status' => 'active',
        ]);

        Sanctum::actingAs($userA);

        // Cannot attach User B's PlatformConnection
        $this->postJson('/api/studio/recommendations', [
            'platform'               => 'youtube',
            'target_format'          => 'long',
            'topic_label'            => 'البرمجة',
            'platform_connection_id' => $connB->id,
        ])->assertStatus(404);

        // Store & Save recommendation
        $createRes = $this->postJson('/api/studio/recommendations', [
            'platform'          => 'youtube',
            'target_format'     => 'long',
            'duration_bucket'   => '5-8m',
            'topic_label'       => 'أتمتة المهام',
            'edited_title'      => '5 أخطاء في أتمتة المهام',
            'angle_tag'         => 'mistakes_warning',
            'hook_pattern'      => 'Proof-First',
            'opportunity_score' => 78.5,
            'confidence_score'  => 85,
            'reasons_json'      => ['طلب بحثي نشط'],
        ])->assertStatus(201);

        $recId = $createRes->json('data.id');
        $this->assertSame('saved', $createRes->json('data.status'));

        // IDOR check: User B gets 404 on User A's recommendation endpoints
        Sanctum::actingAs($userB);
        $this->postJson("/api/studio/recommendations/{$recId}/save")->assertStatus(404);
        $this->postJson("/api/studio/recommendations/{$recId}/reject")->assertStatus(404);
        $this->postJson("/api/studio/recommendations/{$recId}/to-goal")->assertStatus(404);

        // Convert to Goal as owner -> sets goal_id and status='goal_created' + creates 5 tasks
        Sanctum::actingAs($userA);
        $goalRes = $this->postJson("/api/studio/recommendations/{$recId}/to-goal")->assertStatus(201);
        $goalId = $goalRes->json('data.goal.id');
        $this->assertNotNull($goalId);
        $this->assertCount(5, $goalRes->json('data.goal.tasks'));
        $this->assertSame('goal_created', $goalRes->json('data.recommendation.status'));
        $this->assertSame($goalId, $goalRes->json('data.recommendation.goal_id'));

        // Idempotent re-conversion returns existing linked Goal (200)
        $this->postJson("/api/studio/recommendations/{$recId}/to-goal")
            ->assertStatus(200)
            ->assertJsonPath('data.already_linked', true);

        // Reject flow works cleanly on another saved item
        $rec2 = $this->postJson('/api/studio/recommendations', [
            'target_format' => 'short',
            'topic_label'   => 'تصوير الموبايل',
        ])->assertStatus(201)->json('data.id');

        $this->postJson("/api/studio/recommendations/{$rec2}/reject")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'rejected');

        $this->getJson('/api/studio/recommendations?status=goal_created')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');
    }

    public function test_5_studio_research_exposes_phase4_briefs_when_enabled_and_preserves_legacy_keys(): void
    {
        $user = User::create([
            'name' => 'StudioV2', 'email' => 'sv2_' . uniqid() . '@example.com',
            'password' => bcrypt('pass'), 'youtube_api_key' => 'AIzaStudioV2Key',
        ]);
        Sanctum::actingAs($user);

        Http::fake([
            'suggestqueries.google.com/*'           => Http::response(['برمجة', ['برمجة مواقع', 'برمجة بايثون', 'برمجة للمبتدئين', 'برمجة تطبيقات', 'برمجة ألعاب']], 200),
            'trends.google.com/*'                 => Http::response('<rss><channel></channel></rss>', 200),
            'www.googleapis.com/youtube/v3/search*' => Http::response(['items' => [['id' => ['videoId' => 'sv1'], 'snippet' => ['channelId' => 'UCsv1']]]], 200),
            'www.googleapis.com/youtube/v3/videos*' => Http::response(['items' => [[
                'id' => 'sv1',
                'snippet' => ['title' => 'كورس برمجة مواقع', 'channelId' => 'UCsv1', 'channelTitle' => 'DevEG', 'publishedAt' => Carbon::now()->subDays(4)->toIso8601String()],
                'statistics' => ['viewCount' => '40000', 'likeCount' => '1800', 'commentCount' => '120'],
            ]]], 200),
            'www.googleapis.com/youtube/v3/channels*' => Http::response(['items' => [['id' => 'UCsv1', 'statistics' => ['subscriberCount' => '2000']]]], 200),
        ]);

        Config::set('intelligence.v2_opportunity_enabled', true);

        $res = $this->postJson('/api/studio/research', [
            'keyword' => 'برمجة',
            'region'  => 'EG',
            'format'  => 'all',
        ])->assertStatus(200);

        // Legacy keys strictly preserved + Phase 4 opportunity & strategy_briefs populated
        $res->assertJsonStructure([
            'data' => [
                'keyword', 'region', 'mode', 'has_api_key', 'stats',
                'suggestions', 'power_keywords', 'videos', 'ideas', 'trends',
                'opportunity' => ['opportunity_score', 'confidence_score', 'demand_gated', 'reasons', 'breakdown'],
                'strategy_briefs',
                'filtered_duplicates_count',
            ],
        ]);
        $this->assertNotEmpty($res->json('data.strategy_briefs'));
    }

    public function test_6_phase4_migration_rolls_back_cleanly_on_sqlite(): void
    {
        $path = 'database/migrations/2026_12_31_200001_add_phase4_strategy_columns_to_content_recommendations_table.php';
        $m = require base_path($path);
        $m->down();

        $this->assertFalse(Schema::hasColumns('content_recommendations', ['edited_title', 'duration_bucket', 'script_outline_json', 'strategy_version']));

        $m->up();
        $this->assertTrue(Schema::hasColumns('content_recommendations', ['edited_title', 'duration_bucket', 'script_outline_json', 'strategy_version']));
    }
}
