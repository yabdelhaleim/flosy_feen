<?php

namespace Tests\Feature;

use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\ArabicTopicNlpService;
use App\Services\Intelligence\MetricNormalizationService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase3NormalizationAndNlpTest extends TestCase
{
    use RefreshDatabase;

    private MetricNormalizationService $normalizer;
    private ArabicTopicNlpService $nlp;

    protected function setUp(): void
    {
        parent::setUp();
        $this->normalizer = app(MetricNormalizationService::class);
        $this->nlp = app(ArabicTopicNlpService::class);
    }

    public function test_1_log_median_mad_and_leave_one_out_outlier_stability(): void
    {
        // Homogeneous channel [1000, 1000, 1000, 1000, 1000] -> MAD=0 -> sigma uses floor 0.25 -> confidence='low'
        $flat = $this->normalizer->scoreAgainstReference(1000.0, [1000, 1000, 1000, 1000]);
        $this->assertSame(0.0, $flat['z_log']);
        $this->assertSame(0.25, $flat['sigma_log']);
        $this->assertSame('low', $flat['confidence']);

        // Small sample n=3 (<5) returns confidence='low'
        $small = $this->normalizer->scoreAgainstReference(500.0, [1000, 1500, 2000]);
        $this->assertSame('low', $small['confidence']);
        $this->assertSame(3, $small['sample_size']);

        // Adding a 100x viral outlier must NOT explode baseline median (stability vs arithmetic mean)
        $matureCatalog = [1200, 1400, 1300, 1500, 1600, 1350, 1450];
        $robust = $this->normalizer->evaluateOutlierRobustness($matureCatalog);
        $this->assertTrue($robust['eligible']);
        $this->assertGreaterThan(100.0, $robust['mean_shift_pct_100x']);
        $this->assertLessThan(15.0, $robust['median_shift_pct_100x']);

        // Leave-One-Out & format isolation in normalizeCatalog()
        $catalog = [
            ['id' => 'v1', 'views' => 1000, 'format' => 'long', 'published_at' => '2026-11-01T12:00:00Z'],
            ['id' => 'v2', 'views' => 1200, 'format' => 'long', 'published_at' => '2026-11-05T12:00:00Z'],
            ['id' => 'v3', 'views' => 1500, 'format' => 'long', 'published_at' => '2026-11-10T12:00:00Z'],
            ['id' => 'v4', 'views' => 1300, 'format' => 'long', 'published_at' => '2026-11-15T12:00:00Z'],
            ['id' => 'v5', 'views' => 1400, 'format' => 'long', 'published_at' => '2026-11-20T12:00:00Z'],
            ['id' => 's1', 'views' => 90000, 'format' => 'short', 'published_at' => '2026-11-25T12:00:00Z'],
        ];
        $normed = $this->normalizer->normalizeCatalog($catalog, true, Carbon::parse('2026-12-30T12:00:00Z'));
        // Long video v1 baseline median (~1350) must NOT be polluted by 90k Short s1
        $this->assertLessThan(2000.0, $normed[0]['v2_baseline_median']);
        $this->assertSame('B5', $normed[0]['v2_age_bracket']);
    }

    public function test_2_early_monitoring_blocks_false_24h_rescue_while_empirical_snapshots_unlock_b2(): void
    {
        $now = Carbon::parse('2026-12-30T12:00:00Z');

        // 10h-old video with only 50 views against 5,000-view mature catalog MUST return early_monitoring (0 false rescues!)
        $videosUnder24h = [
            ['id' => 'latest_young', 'title' => 'فيديو جديد', 'views' => 50, 'format' => 'long', 'published_at' => $now->copy()->subHours(10)->toIso8601String()],
            ['id' => 'old_1', 'title' => 'قديم 1', 'views' => 5000, 'format' => 'long', 'published_at' => $now->copy()->subDays(15)->toIso8601String()],
            ['id' => 'old_2', 'title' => 'قديم 2', 'views' => 6200, 'format' => 'long', 'published_at' => $now->copy()->subDays(25)->toIso8601String()],
            ['id' => 'old_3', 'title' => 'قديم 3', 'views' => 4800, 'format' => 'long', 'published_at' => $now->copy()->subDays(35)->toIso8601String()],
            ['id' => 'old_4', 'title' => 'قديم 4', 'views' => 5500, 'format' => 'long', 'published_at' => $now->copy()->subDays(45)->toIso8601String()],
            ['id' => 'old_5', 'title' => 'قديم 5', 'views' => 5100, 'format' => 'long', 'published_at' => $now->copy()->subDays(55)->toIso8601String()],
        ];
        $early = $this->normalizer->diagnoseLatestVideo($videosUnder24h, null, null, $now);
        $this->assertSame('early_monitoring', $early['status']);
        $this->assertSame('B1', $early['age_bracket']);
        $this->assertEmpty($early['alternative_titles']);

        // 36h-old video WITHOUT 24h DB snapshots also stays early_monitoring (B2 cannot compare against 30d totals unfairly)
        $videosB2NoSnaps = $videosUnder24h;
        $videosB2NoSnaps[0]['published_at'] = $now->copy()->subHours(36)->toIso8601String();
        $b2NoSnaps = $this->normalizer->diagnoseLatestVideo($videosB2NoSnaps, null, null, $now);
        $this->assertSame('early_monitoring', $b2NoSnaps['status']);
        $this->assertSame('B2', $b2NoSnaps['age_bracket']);

        // Now populate 5 empirical 24h milestone snapshots in DB -> B2 unlocks real comparison & genuine rescue!
        $user = User::create(['name' => 'Emp', 'email' => 'emp_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'external_account_id' => 'UCemp000000000000000001',
            'auth_mode' => 'public_handle', 'status' => 'active',
        ]);
        foreach ([2000, 2400, 2100, 2800, 2200] as $k => $v24) {
            $ci = ContentItem::create([
                'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
                'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3',
                'external_account_id' => $conn->external_account_id, 'format' => 'long',
                'external_id' => "hist_{$k}", 'url' => "https://youtube.com/watch?v=hist_{$k}",
                'title_or_caption' => "Historical {$k}", 'published_at' => $now->copy()->subDays(10 + $k),
            ]);
            ContentMetricSnapshot::create([
                'content_item_id' => $ci->id, 'snapshot_type' => 'milestone', 'milestone_label' => '24h',
                'target_offset_sec' => 100, 'idempotency_key' => 'milestone:youtube_data_v3:24h',
                'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
                'seconds_since_publish' => 86500, 'captured_at' => $now->copy()->subDays(9 + $k), 'views' => $v24,
            ]);
        }

        $b2WithSnaps = $this->normalizer->diagnoseLatestVideo($videosB2NoSnaps, $user->id, $conn->external_account_id, $now);
        $this->assertSame('rescue', $b2WithSnaps['status']);
        $this->assertSame('empirical_24h_snapshots', $b2WithSnaps['diagnostic_mode']);
        $this->assertSame(5, $b2WithSnaps['sample_size']);
    }

    public function test_3_arabic_english_code_switching_stemming_and_two_axis_duplicate_gate(): void
    {
        // Mixed AR+EN gluing ("بالـVANTA", "للـAPI") must extract clean ASCII tokens
        $parsed = $this->nlp->extractContentTokens('تنظيم الميزانية والمصاريف بالـVANTA وربط بالـAPI');
        $this->assertContains('vanta', $parsed['unigrams']);
        $this->assertContains('api', $parsed['unigrams']);
        $this->assertContains('ميزان', $parsed['unigrams']);

        $history = [
            ['title' => 'إزاي تبدأ في البرمجة من الصفر في 2026', 'format' => 'long'],
        ];

        // Same topic + same how_to_tutorial angle + same format -> DUPLICATE
        $dup = $this->nlp->evaluateDuplicateGate('طريقة تعلم البرمجة للمبتدئين خطوة بخطوة', $history, 'long');
        $this->assertSame('duplicate', $dup['decision']);
        $this->assertSame('how_to_tutorial', $dup['candidate_angle']);

        // Same topic ("البرمجة") + DIFFERENT angle (mistakes_warning) -> FRESH_ANGLE (not rejected!)
        $fresh = $this->nlp->evaluateDuplicateGate('5 أخطاء بتدمر تعلمك للبرمجة في البداية', $history, 'long');
        $this->assertSame('fresh_angle', $fresh['decision']);
        $this->assertSame('mistakes_warning', $fresh['candidate_angle']);

        // Completely unrelated topic -> NOVEL
        $novel = $this->nlp->evaluateDuplicateGate('أفضل طريقة لتحضير القهوة المختصة في المنزل', $history, 'long');
        $this->assertSame('novel', $novel['decision']);
    }

    public function test_4_unbiased_channel_dna_excludes_unknown_format_contamination(): void
    {
        $now = Carbon::parse('2026-12-30T12:00:00Z');
        $videos = [
            // Unknown-format viral item (e.g. 90s post-2024 video without authoritative type) must be excluded from format winner
            ['id' => 'u1', 'title' => 'فيديو غير محدد', 'views' => 500000, 'duration_seconds' => 90, 'published_at' => $now->copy()->subDays(12)->toIso8601String(), 'published_hour' => 15],
            ['id' => 'l1', 'title' => 'كورس Laravel للمبتدئين 1', 'views' => 3000, 'format' => 'long', 'duration_seconds' => 420, 'published_at' => $now->copy()->subDays(10)->toIso8601String(), 'published_hour' => 20],
            ['id' => 'l2', 'title' => 'كورس Laravel للمبتدئين 2', 'views' => 3200, 'format' => 'long', 'duration_seconds' => 430, 'published_at' => $now->copy()->subDays(17)->toIso8601String(), 'published_hour' => 20],
            ['id' => 'l3', 'title' => 'كورس Laravel للمبتدئين 3', 'views' => 2900, 'format' => 'long', 'duration_seconds' => 410, 'published_at' => $now->copy()->subDays(24)->toIso8601String(), 'published_hour' => 20],
            ['id' => 'l4', 'title' => 'فلوج عام عن السفر', 'views' => 600, 'format' => 'long', 'duration_seconds' => 800, 'published_at' => $now->copy()->subDays(28)->toIso8601String(), 'published_hour' => 12],
            ['id' => 'l5', 'title' => 'مراجعة سريعة للعمل', 'views' => 800, 'format' => 'long', 'duration_seconds' => 750, 'published_at' => $now->copy()->subDays(31)->toIso8601String(), 'published_hour' => 12],
        ];

        $dna = $this->normalizer->analyzeUnbiasedChannelDNA($videos, $this->nlp, $now);
        $this->assertSame(1, $dna['excluded_unknown_count']);
        $this->assertSame('medium', $dna['confidence']);
        $this->assertSame('متوسط مثالي (5–8 دقايق)', $dna['best_length_label']);
        $this->assertSame('8:00 PM', $dna['peak_hour']);
        $this->assertArrayHasKey('long', $dna['format_breakdown']);
        $this->assertArrayNotHasKey('unknown', $dna['format_breakdown']);
    }

    public function test_5_offline_calibration_beats_legacy_baseline_and_cli_commands_work(): void
    {
        $datasetPath = app_path('Services/Intelligence/Data/ar_en_topic_pairs.json');
        $pairs = json_decode((string) file_get_contents($datasetPath), true);
        $this->assertGreaterThanOrEqual(80, count($pairs));

        $eval = $this->nlp->calibrateAndEvaluatePairs($pairs);
        $this->assertTrue($eval['eligible']);
        $this->assertGreaterThan($eval['test_legacy_macro_f1'], $eval['test_v2_macro_f1']);

        $user = User::create(['name' => 'CLI Tag', 'email' => 'cli_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $item = ContentItem::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
            'discovery_source' => 'youtube_rss', 'format' => 'unknown', 'external_id' => 'cli_1',
            'url' => 'https://youtube.com/watch?v=cli_1', 'title_or_caption' => 'مقارنة تطبيق Notion مع Trello للعمل بالـVANTA',
        ]);

        $this->assertSame(0, Artisan::call('intelligence:tag-content-tokens'));
        $tagged = $item->fresh();
        $this->assertSame('comparison_versus', $tagged->angle_tag);
        $this->assertContains('vanta', $tagged->tokens_json['unigrams'] ?? []);

        $this->assertSame(0, Artisan::call('intelligence:calibrate-offline'));
    }

    public function test_6_v2_feature_flag_integrates_copilot_and_studio_while_rollback_preserves_legacy(): void
    {
        $user = User::create([
            'name' => 'V2 Flag User', 'email' => 'v2_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'), 'youtube_api_key' => 'AIzaV2FlagTestKey',
        ]);
        Sanctum::actingAs($user);

        Http::fake([
            'suggestqueries.google.com/*' => Http::response(['برمجة', ['برمجة بالـAI للمبتدئين', 'تطوير المواقع بـLaravel']], 200),
            'trends.google.com/*'         => Http::response('<rss><channel></channel></rss>', 200),
            'www.googleapis.com/youtube/v3/search*'   => Http::response(['items' => []], 200),
            'www.googleapis.com/youtube/v3/channels*' => function ($req) {
                $h = $req->data()['forHandle'] ?? '';
                if ($h === 'rivalv2') {
                    return Http::response(['items' => [[
                        'id' => 'UCrivalV20000000000000001', 'snippet' => ['title' => 'Rival V2'],
                        'statistics' => ['subscriberCount' => '5000', 'viewCount' => '100000', 'videoCount' => '20'],
                        'contentDetails' => ['relatedPlaylists' => ['uploads' => 'UUrivalV2']],
                    ]]], 200);
                }
                return Http::response(['items' => [[
                    'id' => 'UCmineV200000000000000001', 'snippet' => ['title' => 'Mine V2'],
                    'statistics' => ['subscriberCount' => '1000', 'viewCount' => '40000', 'videoCount' => '20'],
                    'contentDetails' => ['relatedPlaylists' => ['uploads' => 'UUmineV2']],
                ]]], 200);
            },
            'www.googleapis.com/youtube/v3/playlistItems*' => function ($req) {
                $pl = $req->data()['playlistId'] ?? '';
                if ($pl === 'UUrivalV2') {
                    return Http::response(['items' => [
                        ['snippet' => ['resourceId' => ['videoId' => 'rv1']]],
                        ['snippet' => ['resourceId' => ['videoId' => 'rv2']]],
                        ['snippet' => ['resourceId' => ['videoId' => 'rv3']]],
                    ]], 200);
                }
                return Http::response(['items' => [
                    ['snippet' => ['resourceId' => ['videoId' => 'mv1']]],
                    ['snippet' => ['resourceId' => ['videoId' => 'mv2']]],
                    ['snippet' => ['resourceId' => ['videoId' => 'mv3']]],
                    ['snippet' => ['resourceId' => ['videoId' => 'mv4']]],
                    ['snippet' => ['resourceId' => ['videoId' => 'mv5']]],
                    ['snippet' => ['resourceId' => ['videoId' => 'mv6']]],
                ]], 200);
            },
            'www.googleapis.com/youtube/v3/videos*' => function ($req) {
                $ids = (string) ($req->data()['id'] ?? '');
                if (str_contains($ids, 'rv1')) {
                    return Http::response(['items' => [
                        // Rival covered same topic + different angle (fresh_angle breakout) vs duplicate vs low-view
                        ['id' => 'rv1', 'snippet' => ['title' => '5 أخطاء بتدمر تعلمك للبرمجة', 'publishedAt' => Carbon::now()->subDays(4)->toIso8601String()], 'statistics' => ['viewCount' => '25000', 'likeCount' => '800', 'commentCount' => '40'], 'contentDetails' => ['duration' => 'PT6M']],
                        ['id' => 'rv2', 'snippet' => ['title' => 'إزاي تبدأ في البرمجة خطوة بخطوة', 'publishedAt' => Carbon::now()->subDays(8)->toIso8601String()], 'statistics' => ['viewCount' => '22000', 'likeCount' => '700', 'commentCount' => '30'], 'contentDetails' => ['duration' => 'PT6M']],
                        ['id' => 'rv3', 'snippet' => ['title' => 'مراجعة عامة', 'publishedAt' => Carbon::now()->subDays(14)->toIso8601String()], 'statistics' => ['viewCount' => '1500', 'likeCount' => '40', 'commentCount' => '2'], 'contentDetails' => ['duration' => 'PT6M']],
                    ]], 200);
                }
                // Latest mv1 is 8h old -> under V2 MUST be 'early_monitoring', under legacy MUST be 'rescue'
                return Http::response(['items' => [
                    ['id' => 'mv1', 'snippet' => ['title' => 'فيديو جديد الآن', 'publishedAt' => Carbon::now()->subHours(8)->toIso8601String()], 'statistics' => ['viewCount' => '100', 'likeCount' => '10', 'commentCount' => '1'], 'contentDetails' => ['duration' => 'PT7M']],
                    ['id' => 'mv2', 'snippet' => ['title' => 'إزاي تبدأ في البرمجة من الصفر', 'publishedAt' => Carbon::now()->subDays(8)->toIso8601String()], 'statistics' => ['viewCount' => '4000', 'likeCount' => '200', 'commentCount' => '20'], 'contentDetails' => ['duration' => 'PT7M']],
                    ['id' => 'mv3', 'snippet' => ['title' => 'تطوير المواقع بـLaravel', 'publishedAt' => Carbon::now()->subDays(12)->toIso8601String()], 'statistics' => ['viewCount' => '4200', 'likeCount' => '210', 'commentCount' => '20'], 'contentDetails' => ['duration' => 'PT7M']],
                    ['id' => 'mv4', 'snippet' => ['title' => 'تنظيم الوقت', 'publishedAt' => Carbon::now()->subDays(18)->toIso8601String()], 'statistics' => ['viewCount' => '3800', 'likeCount' => '180', 'commentCount' => '15'], 'contentDetails' => ['duration' => 'PT7M']],
                    ['id' => 'mv5', 'snippet' => ['title' => 'تصميم واجهات الويب', 'publishedAt' => Carbon::now()->subDays(22)->toIso8601String()], 'statistics' => ['viewCount' => '4100', 'likeCount' => '190', 'commentCount' => '15'], 'contentDetails' => ['duration' => 'PT7M']],
                    ['id' => 'mv6', 'snippet' => ['title' => 'استخدام قواعد البيانات', 'publishedAt' => Carbon::now()->subDays(29)->toIso8601String()], 'statistics' => ['viewCount' => '3900', 'likeCount' => '170', 'commentCount' => '10'], 'contentDetails' => ['duration' => 'PT7M']],
                ]], 200);
            },
        ]);

        // V2 enabled -> early_monitoring + fresh_angle competitor gap + AR/EN tokenized power_keywords
        Config::set('intelligence.v2_metrics_enabled', true);

        $studioRes = $this->postJson('/api/studio/research', ['keyword' => 'برمجة', 'region' => 'EG', 'format' => 'all']);
        $studioRes->assertStatus(200);
        $this->assertContains('laravel', $studioRes->json('data.power_keywords'));

        $campRes = $this->postJson('/api/copilot', [
            'title' => 'نمو V2', 'domain' => 'content', 'objective' => 'subscribers',
            'source_identifier' => '@minev2', 'competitor_sources' => ['@rivalv2'],
            'target_gain' => 1000, 'duration_days' => 30,
        ])->assertStatus(201);
        $campId = $campRes->json('data.id');

        $v2Dash = $this->getJson("/api/copilot/{$campId}")->assertStatus(200);
        $v2Dash->assertJsonPath('data.insights.latest_video_check.status', 'early_monitoring');
        $gaps = $v2Dash->json('data.insights.competitor_gaps');
        $this->assertCount(1, $gaps);
        $this->assertSame('fresh_angle', $gaps[0]['gap_type']);

        // Instant rollback test: INTELLIGENCE_V2_METRICS=false reverts cleanly to legacy rescue behavior
        Config::set('intelligence.v2_metrics_enabled', false);
        $legacySync = $this->postJson("/api/copilot/{$campId}/sync")->assertStatus(200);
        $legacySync->assertJsonPath('data.insights.latest_video_check.status', 'rescue');
    }
}
