<?php

namespace Tests\Feature;

use App\Models\ActiveAdOpportunity;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentMetricSnapshotArchive;
use App\Models\User;
use App\Services\Intelligence\PeriodicSnapshotArchiver;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase10ActiveAdsAndArchivalTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_active_ads_enforces_hard_p25_eligibility_and_expiry_without_phase9(): void
    {
        Config::set('intelligence.active_ads_enabled', true);

        $user = User::create(['name' => 'AdU', 'email' => 'adu_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        // Creator has P25 = ~3,000 views ('micro' tier >= 2000) and NO Phase 9 predictors enabled
        foreach ([2800, 3000, 3200, 3500, 4000] as $i => $views) {
            ContentItem::create([
                'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
                'discovery_source' => 'youtube_data_v3', 'format' => 'long',
                'external_id' => "ad_v_{$i}", 'url' => "https://youtube.com/watch?v=ad_v_{$i}",
                'title_or_caption' => "كورس البرمجة وأدوات SaaS {$i}", 'published_at' => Carbon::now()->subDays($i + 5),
                'latest_views' => $views,
            ]);
        }

        // 1. Eligible active campaign (min_p25=2500, micro, not expired)
        $eligible = ActiveAdOpportunity::create([
            'brand_name'     => 'CloudEG',
            'vertical_slug'  => 'tech_saas',
            'campaign_title' => 'رعاية أدوات البرمجة',
            'platform'       => 'youtube',
            'min_p25_views'  => 2500,
            'required_tier'  => 'micro',
            'payout_model'   => 'flat_sponsorship',
            'payout_display' => '5,000 ج.م / فيديو',
            'expires_at'     => Carbon::now('UTC')->addDays(15),
            'is_active'      => true,
        ]);

        // 2. Expired campaign (MUST be excluded)
        ActiveAdOpportunity::create([
            'brand_name'     => 'OldBrand',
            'vertical_slug'  => 'tech_saas',
            'campaign_title' => 'عرض منتهي',
            'platform'       => 'youtube',
            'min_p25_views'  => 500,
            'required_tier'  => 'nano',
            'payout_model'   => 'cpa_fixed',
            'payout_display' => '100 ج.م / تسجيل',
            'expires_at'     => Carbon::now('UTC')->subDay(),
            'is_active'      => true,
        ]);

        // 3. Ineligible high-tier campaign (min_p25=50,000, mid tier -> MUST be excluded)
        ActiveAdOpportunity::create([
            'brand_name'     => 'MacroBrand',
            'vertical_slug'  => 'tech_saas',
            'campaign_title' => 'حملة كبار القنوات',
            'platform'       => 'youtube',
            'min_p25_views'  => 50000,
            'required_tier'  => 'mid',
            'payout_model'   => 'cpm',
            'payout_display' => '300 ج.م CPM',
            'expires_at'     => Carbon::now('UTC')->addDays(10),
            'is_active'      => true,
        ]);

        $res = $this->getJson('/api/intelligence/active-ads')->assertStatus(200);
        $data = $res->json('data');

        $this->assertSame('micro', $data['commercial_tier']);
        $this->assertCount(1, $data['eligible_campaigns']);
        $this->assertSame($eligible->id, $data['eligible_campaigns'][0]['id']);
        $this->assertSame(1, $data['ineligible_count']);

        // Kill-switch blocks active ads when disabled
        Config::set('intelligence.active_ads_enabled', false);
        $this->getJson('/api/intelligence/active-ads')->assertStatus(403);
    }

    public function test_2_non_destructive_archival_moves_old_periodic_only_and_keeps_milestones_forever(): void
    {
        $user = User::create(['name' => 'Arch', 'email' => 'arch_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $item = ContentItem::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
            'discovery_source' => 'youtube_data_v3', 'format' => 'long',
            'external_id' => 'arch_1', 'url' => 'https://youtube.com/watch?v=arch_1',
            'title_or_caption' => 'Archival Video', 'published_at' => Carbon::now('UTC')->subDays(400),
        ]);

        // Old periodic snapshot (>90d) -> MUST move to archive
        $oldPeriodic = ContentMetricSnapshot::create([
            'content_item_id' => $item->id, 'snapshot_type' => 'periodic',
            'idempotency_key' => 'periodic:youtube_data_v3:2025-10-01-08', 'source_mode' => 'youtube_data_v3',
            'metric_schema_version' => 'v1', 'captured_at' => Carbon::now('UTC')->subDays(120), 'views' => 1500,
        ]);

        // Recent periodic snapshot (15d) -> MUST stay in live table
        $recentPeriodic = ContentMetricSnapshot::create([
            'content_item_id' => $item->id, 'snapshot_type' => 'periodic',
            'idempotency_key' => 'periodic:youtube_data_v3:2026-12-15-08', 'source_mode' => 'youtube_data_v3',
            'metric_schema_version' => 'v1', 'captured_at' => Carbon::now('UTC')->subDays(15), 'views' => 2500,
        ]);

        // Old milestone snapshot (365d captured 150 days ago) -> MUST NEVER be archived or deleted!
        $oldMilestone = ContentMetricSnapshot::create([
            'content_item_id' => $item->id, 'snapshot_type' => 'milestone', 'milestone_label' => '365d',
            'target_offset_sec' => 0, 'idempotency_key' => 'milestone:youtube_data_v3:365d',
            'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
            'seconds_since_publish' => 31536000, 'captured_at' => Carbon::now('UTC')->subDays(150), 'views' => 9800,
        ]);

        $this->assertSame(0, Artisan::call('intelligence:archive-periodic-snapshots', ['--days' => 90]));

        $this->assertNull(ContentMetricSnapshot::find($oldPeriodic->id));
        $this->assertNotNull(ContentMetricSnapshot::find($recentPeriodic->id));
        $this->assertNotNull(ContentMetricSnapshot::find($oldMilestone->id));

        $archivedRow = ContentMetricSnapshotArchive::where('original_snapshot_id', $oldPeriodic->id)->first();
        $this->assertNotNull($archivedRow);
        $this->assertSame(1500, (int) $archivedRow->views);
    }

    public function test_3_phase10_migration_rolls_back_cleanly_on_sqlite(): void
    {
        $path = 'database/migrations/2026_12_31_600001_create_active_ads_and_archive_tables.php';
        $m = require base_path($path);
        $m->down();

        $this->assertFalse(Schema::hasTable('content_metric_snapshots_archive'));
        $this->assertFalse(Schema::hasTable('active_ad_opportunities'));

        $m->up();
        $this->assertTrue(Schema::hasTable('active_ad_opportunities'));
        $this->assertTrue(Schema::hasTable('content_metric_snapshots_archive'));
    }
}
