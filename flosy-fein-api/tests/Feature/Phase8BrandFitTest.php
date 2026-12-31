<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\CreatorBrandFitReport;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase8BrandFitTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_single_viral_spike_cannot_inflate_p25_commercial_tier_and_non_offer_flag_present(): void
    {
        Config::set('intelligence.brand_fit_enabled', true);

        $user = User::create(['name' => 'BF', 'email' => 'bf_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        // 7 normal videos ~1,200 views + 1 massive 1,500,000 viral spike
        // Mean would be ~188,550 (macro!), whereas P25 stable lower-bound remains ~1,200 (nano!)
        foreach ([1100, 1150, 1200, 1250, 1300, 1350, 1400, 1500000] as $idx => $views) {
            ContentItem::create([
                'user_id'          => $user->id,
                'platform'         => 'youtube',
                'ownership_scope'  => 'owned',
                'discovery_source' => 'youtube_data_v3',
                'format'           => 'long',
                'external_id'      => "bf_v_{$idx}",
                'url'              => "https://youtube.com/watch?v=bf_v_{$idx}",
                'title_or_caption' => "شرح أدوات البرمجة وتطبيقات AI {$idx}",
                'published_at'     => Carbon::now()->subDays($idx + 5),
                'latest_views'     => $views,
            ]);
        }

        $res = $this->getJson('/api/intelligence/brand-fit')->assertStatus(200);
        $data = $res->json('data');

        $this->assertLessThan(2000, $data['p25_stable_views']);
        $this->assertSame('nano', $data['commercial_tier']);
        $this->assertFalse($data['is_active_paid_offer']);
        $this->assertStringContainsString('لا يمثل عرض إعلاني مدفوع نشط', $data['disclaimer']);

        // Missing OAuth demographics MUST cap confidence <= 55
        $this->assertFalse($data['has_oauth_demographics']);
        $this->assertLessThanOrEqual(55, $data['confidence_score']);

        // Top matching vertical should be tech_saas
        $this->assertSame('tech_saas', $data['verticals'][0]['vertical_slug']);

        // Persisted DB report also explicitly records is_active_paid_offer = false
        $dbReport = CreatorBrandFitReport::where('user_id', $user->id)
            ->where('vertical_slug', 'tech_saas')
            ->firstOrFail();
        $this->assertFalse($dbReport->is_active_paid_offer);
    }

    public function test_2_kill_switch_blocks_brand_fit_and_migration_rolls_back_cleanly(): void
    {
        $user = User::create(['name' => 'BF2', 'email' => 'bf2_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        Config::set('intelligence.brand_fit_enabled', false);
        $this->getJson('/api/intelligence/brand-fit')->assertStatus(403);

        $path = 'database/migrations/2026_12_31_400001_create_brand_fit_tables.php';
        $m = require base_path($path);
        $m->down();

        $this->assertFalse(Schema::hasTable('creator_brand_fit_reports'));
        $this->assertFalse(Schema::hasTable('brand_vertical_taxonomies'));

        $m->up();
        $this->assertTrue(Schema::hasTable('brand_vertical_taxonomies'));
        $this->assertTrue(Schema::hasTable('creator_brand_fit_reports'));
    }
}
