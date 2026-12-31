<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\User;
use App\Services\Intelligence\BestTimePredictorService;
use App\Services\Intelligence\FunnelCalibrationService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase9PredictiveIntelligenceTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_all_predictors_force_insufficient_evidence_below_thresholds(): void
    {
        Config::set('intelligence.predictors_enabled', true);

        $user = User::create(['name' => 'GateLow', 'email' => 'gl_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        // Only 10 videos (below 30 for Best-Time, below 15 for Topic, below 8+8 for Format, below 25 for Outcome)
        for ($i = 0; $i < 10; $i++) {
            $ci = ContentItem::create([
                'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
                'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => "gl_{$i}", 'url' => "https://youtube.com/watch?v=gl_{$i}",
                'title_or_caption' => "Video {$i}", 'published_at' => Carbon::now()->subDays($i + 5),
                'latest_views' => 1500,
            ]);
            ContentMetricSnapshot::create([
                'content_item_id' => $ci->id, 'snapshot_type' => 'milestone', 'milestone_label' => '24h',
                'target_offset_sec' => 0, 'idempotency_key' => 'milestone:youtube_data_v3:24h',
                'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
                'seconds_since_publish' => 86400, 'captured_at' => Carbon::now()->subDays($i + 4), 'views' => 1500,
            ]);
        }

        $res = $this->getJson('/api/intelligence/predictions')->assertStatus(200);
        $data = $res->json('data');

        $this->assertSame('insufficient_evidence', $data['gates']['best_time']['status']);
        $this->assertSame('insufficient_evidence', $data['gates']['topic']['status']);
        $this->assertSame('insufficient_evidence', $data['gates']['format']['status']);
        $this->assertSame('insufficient_evidence', $data['gates']['outcome']['status']);
        $this->assertSame('insufficient_evidence', $data['best_time']['status']);
        $this->assertNull($data['best_time']['best_window']);
        $this->assertStringContainsString('10/30', $data['gates']['best_time']['progress_label']);
    }

    public function test_2_low_ctr_penalizes_title_hook_weight_without_degrading_topic_weight(): void
    {
        $user = User::create(['name' => 'Funnel', 'email' => 'fn_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $item = ContentItem::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
            'discovery_source' => 'youtube_analytics_v2', 'format' => 'long',
            'external_id' => 'fn_1', 'url' => 'https://youtube.com/watch?v=fn_1',
            'title_or_caption' => 'كورس Laravel', 'published_at' => Carbon::now()->subDays(10),
        ]);

        // High Impressions (25,000) + Low CTR (1.8% < 4.0%) -> packaging bottleneck, topic weight MUST NOT drop
        ContentMetricSnapshot::create([
            'content_item_id' => $item->id, 'snapshot_type' => 'periodic',
            'idempotency_key' => 'periodic:youtube_reporting_a1:2026-12-20-00',
            'source_mode' => 'youtube_reporting_a1', 'metric_schema_version' => 'v1_reporting_reach',
            'captured_at' => Carbon::now()->subDays(5), 'impressions' => 25000, 'ctr' => 1.8,
        ]);

        $cal = app(FunnelCalibrationService::class)->calibrateForUser($user->id);

        $this->assertTrue($cal['eligible']);
        $this->assertSame('packaging_title_hook', $cal['bottleneck']);
        $this->assertLessThan(1.0, $cal['title_hook_weight']);
        $this->assertGreaterThanOrEqual(1.0, $cal['topic_weight']);
    }

    public function test_3_best_time_unlocks_when_30_samples_beat_baseline_mae_and_flag_off_locks(): void
    {
        Config::set('intelligence.predictors_enabled', true);

        $user = User::create(['name' => 'BT', 'email' => 'bt_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);

        // 34 videos: Friday evening (dayOfWeek=5, hour=20) consistently gets ~12,000 views at 24h;
        // Monday morning (dayOfWeek=1, hour=8) consistently gets ~800 views at 24h.
        $baseSunday = Carbon::parse('2026-11-01T00:00:00Z'); // Sunday
        for ($i = 0; $i < 34; $i++) {
            $isFriEve = ($i % 2 === 0);
            $pub = $baseSunday->copy()
                ->addWeeks(intdiv($i, 2))
                ->addDays($isFriEve ? 5 : 1)
                ->setHour($isFriEve ? 20 : 8);

            $views24h = $isFriEve ? (11500 + ($i * 40)) : (750 + ($i * 10));

            $ci = ContentItem::create([
                'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
                'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => "bt_{$i}", 'url' => "https://youtube.com/watch?v=bt_{$i}",
                'title_or_caption' => "BT {$i}", 'published_at' => $pub, 'latest_views' => $views24h,
            ]);
            ContentMetricSnapshot::create([
                'content_item_id' => $ci->id, 'snapshot_type' => 'milestone', 'milestone_label' => '24h',
                'target_offset_sec' => 0, 'idempotency_key' => 'milestone:youtube_data_v3:24h',
                'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
                'seconds_since_publish' => 86400, 'captured_at' => $pub->copy()->addHours(24), 'views' => $views24h,
            ]);
        }

        $res = app(BestTimePredictorService::class)->predictForUser($user->id);
        $this->assertSame('active', $res['best_time']['status']);
        $this->assertSame('5:3', $res['best_time']['best_window']['window_key']);
        $this->assertLessThan($res['best_time']['baseline_mae'], $res['best_time']['mae_score']);

        // Rollback flag locks predictors cleanly back to insufficient_evidence
        Config::set('intelligence.predictors_enabled', false);
        $locked = app(BestTimePredictorService::class)->predictForUser($user->id);
        $this->assertSame('insufficient_evidence', $locked['best_time']['status']);
        $this->assertNull($locked['best_time']['best_window']);
    }

    public function test_4_phase9_migration_rolls_back_cleanly_on_sqlite(): void
    {
        $path = 'database/migrations/2026_12_31_500001_create_predictive_intelligence_tables.php';
        $m = require base_path($path);
        $m->down();

        $this->assertFalse(Schema::hasTable('prediction_audit_logs'));
        $this->assertFalse(Schema::hasTable('creator_intelligence_profiles'));

        $m->up();
        $this->assertTrue(Schema::hasTable('creator_intelligence_profiles'));
        $this->assertTrue(Schema::hasTable('prediction_audit_logs'));
    }
}
