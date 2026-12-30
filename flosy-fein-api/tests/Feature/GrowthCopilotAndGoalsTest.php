<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\Goal;
use App\Models\GrowthCampaign;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class GrowthCopilotAndGoalsTest extends TestCase
{
    use RefreshDatabase;

    private function actingUser(): User
    {
        $user = User::create([
            'name' => 'Youssef Test',
            'email' => 'youssef_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
            'salary_amount' => 15000,
            'salary_day' => 25,
            'youtube_api_key' => 'AIzaTestUserKey123456',
        ]);
        Sanctum::actingAs($user);
        return $user;
    }

    public function test_goals_lifecycle_xp_rebalance_split_and_security(): void
    {
        $user = $this->actingUser();
        $otherUser = User::create([
            'name' => 'Other User',
            'email' => 'other_' . uniqid() . '@example.com',
            'password' => bcrypt('password123'),
        ]);

        // 1. Create goal with reverse engineering
        $res = $this->postJson('/api/goals', [
            'title' => 'إطلاق منصة VANTA',
            'domain' => 'coding',
            'total_hours' => 5,
            'daily_minutes' => 60,
            'deadline' => Carbon::today()->addDays(4)->toDateString(),
            'target_amount' => 10000,
        ]);

        $res->assertStatus(201)->assertJsonPath('status', 'success');
        $goalId = $res->json('data.id');
        $tasks = $res->json('data.tasks');
        $this->assertGreaterThanOrEqual(5, count($tasks));

        // 2. IDOR protection: other user cannot view or delete
        Sanctum::actingAs($otherUser);
        $this->getJson("/api/goals/{$goalId}")->assertStatus(404);
        $this->deleteJson("/api/goals/{$goalId}")->assertStatus(404);

        // Switch back to owner
        Sanctum::actingAs($user);

        // 3. Complete task + prevent duplicate completion
        $taskId = $tasks[0]['id'];
        $this->patchJson("/api/goal-tasks/{$taskId}/complete")->assertStatus(200);
        $this->patchJson("/api/goal-tasks/{$taskId}/complete")->assertStatus(422);

        // 4. Reward claim blocked if insufficient XP
        $rewardRes = $this->postJson('/api/goals/rewards', [
            'title' => 'خروجة نهاية الأسبوع',
            'xp_required' => 500,
        ])->assertStatus(201);
        $rewardId = $rewardRes->json('data.id');
        $this->patchJson("/api/goals/rewards/{$rewardId}/claim")->assertStatus(422);

        // 5. Postpone 3 times & split without XP inflation
        $secondTaskId = $tasks[1]['id'];
        $this->patchJson("/api/goal-tasks/{$secondTaskId}/postpone")->assertStatus(200);
        $this->patchJson("/api/goal-tasks/{$secondTaskId}/postpone")->assertStatus(200);
        $post3 = $this->patchJson("/api/goal-tasks/{$secondTaskId}/postpone")->assertStatus(200);
        $this->assertStringContainsString('3 خطوات', $post3->json('message'));

        $splitRes = $this->postJson("/api/goal-tasks/{$secondTaskId}/split")->assertStatus(200);
        $this->assertCount(3, $splitRes->json('data'));

        // 6. Financial sync & add savings
        $this->postJson("/api/goals/{$goalId}/savings", ['amount' => 2500])
            ->assertStatus(200)
            ->assertJsonPath('data.financial_sync.saved_amount', 2500);
    }

    public function test_content_studio_ssrf_and_research_algorithms(): void
    {
        $this->actingUser();

        Http::fake([
            'suggestqueries.google.com/*' => Http::response(['bermaja', ['برمجة مواقع', 'برمجة للمبتدئين', 'برمجة بايثون']], 200),
            'trends.google.com/*' => Http::response('<rss><channel><item><title>تطوير الذات</title></item></channel></rss>', 200),
            'www.googleapis.com/youtube/v3/search*' => Http::response([
                'items' => [
                    ['id' => ['videoId' => 'vid1'], 'snippet' => ['channelId' => 'UC1234567890123456789012']],
                ],
            ], 200),
            'www.googleapis.com/youtube/v3/videos*' => Http::response([
                'items' => [
                    [
                        'id' => 'vid1',
                        'snippet' => [
                            'title' => 'أقوى كورس برمجة مواقع مجاني',
                            'channelId' => 'UC1234567890123456789012',
                            'channelTitle' => 'Tech Egypt',
                            'publishedAt' => Carbon::now()->subDays(5)->toIso8601String(),
                            'thumbnails' => ['medium' => ['url' => 'https://img.youtube.com/vi/vid1/mqdefault.jpg']],
                        ],
                        'statistics' => ['viewCount' => '50000', 'likeCount' => '2500', 'commentCount' => '300'],
                    ],
                ],
            ], 200),
            'www.googleapis.com/youtube/v3/channels*' => Http::response([
                'items' => [
                    ['id' => 'UC1234567890123456789012', 'statistics' => ['subscriberCount' => '5000']],
                ],
            ], 200),
        ]);

        // Research endpoint
        $res = $this->postJson('/api/studio/research', [
            'keyword' => 'برمجة',
            'region' => 'EG',
            'format' => 'all',
        ]);
        $res->assertStatus(200)
            ->assertJsonPath('data.has_api_key', true)
            ->assertJsonPath('data.videos.0.outlier_ratio', 10);
        $this->assertNotEmpty($res->json('data.ideas'));

        // SSRF check: non-YouTube URL rejected
        $this->postJson('/api/studio/channel', ['channel' => 'http://127.0.0.1/admin'])
            ->assertStatus(422);

        // CTR Scorer
        $this->postJson('/api/studio/score-title', ['title' => '5 أخطاء في البرمجة إزاي تتجنبها في 2026؟'])
            ->assertStatus(200)
            ->assertJsonStructure(['data' => ['score', 'reasons']]);
    }

    public function test_growth_copilot_rescue_dna_competitor_gap_budget_sync_and_study(): void
    {
        $user = $this->actingUser();

        // Log an expense for Creator Budget Sync
        Expense::create([
            'user_id' => $user->id,
            'title' => 'مايكروفون وإضاءة تصوير',
            'amount' => 1000,
            'category' => 'shopping',
            'date' => Carbon::today()->toDateString(),
        ]);

        Http::fake([
            'www.googleapis.com/youtube/v3/channels*' => function ($request) {
                $handle = $request->data()['forHandle'] ?? '';
                if ($handle === 'rivalchannel') {
                    return Http::response([
                        'items' => [[
                            'id' => 'UCrival0000000000000001',
                            'snippet' => ['title' => 'Rival Channel'],
                            'statistics' => ['subscriberCount' => '10000', 'viewCount' => '200000', 'videoCount' => '40'],
                            'contentDetails' => ['relatedPlaylists' => ['uploads' => 'UUrival']],
                        ]],
                    ], 200);
                }
                return Http::response([
                    'items' => [[
                        'id' => 'UCmychannel000000000001',
                        'snippet' => ['title' => 'My Channel'],
                        'statistics' => ['subscriberCount' => '500', 'viewCount' => '25000', 'videoCount' => '15'],
                        'contentDetails' => ['relatedPlaylists' => ['uploads' => 'UUmy']],
                    ]],
                ], 200);
            },
            'www.googleapis.com/youtube/v3/playlistItems*' => function ($request) {
                $pl = $request->data()['playlistId'] ?? '';
                if ($pl === 'UUrival') {
                    return Http::response([
                        'items' => [
                            ['snippet' => ['resourceId' => ['videoId' => 'r1']]],
                            ['snippet' => ['resourceId' => ['videoId' => 'r2']]],
                        ],
                    ], 200);
                }
                return Http::response([
                    'items' => [
                        ['snippet' => ['resourceId' => ['videoId' => 'm1']]],
                        ['snippet' => ['resourceId' => ['videoId' => 'm2']]],
                        ['snippet' => ['resourceId' => ['videoId' => 'm3']]],
                    ],
                ], 200);
            },
            'www.googleapis.com/youtube/v3/videos*' => function ($request) {
                $ids = $request->data()['id'] ?? '';
                if ($ids === 'dQw4w9WgXcQ') {
                    return Http::response([
                        'items' => [[
                            'id' => 'dQw4w9WgXcQ',
                            'snippet' => [
                                'title' => 'درس Laravel المتقدم',
                                'channelTitle' => 'Academy',
                                'description' => "00:00 المقدمة\n05:20 الشرح العملي",
                            ],
                        ]],
                    ], 200);
                }
                if (str_contains($ids, 'r1')) {
                    return Http::response([
                        'items' => [
                            [
                                'id' => 'r1',
                                'snippet' => ['title' => 'موضوع جديد حصري للتسويق الإلكتروني', 'publishedAt' => Carbon::now()->subDays(5)->toIso8601String()],
                                'statistics' => ['viewCount' => '50000', 'likeCount' => '2000', 'commentCount' => '150'],
                                'contentDetails' => ['duration' => 'PT6M30S'],
                            ],
                            [
                                'id' => 'r2',
                                'snippet' => ['title' => 'فيديو قديم عادي', 'publishedAt' => Carbon::now()->subDays(10)->toIso8601String()],
                                'statistics' => ['viewCount' => '5000', 'likeCount' => '100', 'commentCount' => '10'],
                                'contentDetails' => ['duration' => 'PT4M00S'],
                            ],
                        ],
                    ], 200);
                }
                // Latest video m1 is weak (< 60% of avg) -> triggers 48h Rescue + 3 alternative titles
                return Http::response([
                    'items' => [
                        [
                            'id' => 'm1',
                            'snippet' => ['title' => 'فلوج روتيني', 'publishedAt' => Carbon::now()->subDay()->setHour(20)->toIso8601String()],
                            'statistics' => ['viewCount' => '300', 'likeCount' => '20', 'commentCount' => '2'],
                            'contentDetails' => ['duration' => 'PT12M00S'],
                        ],
                        [
                            'id' => 'm2',
                            'snippet' => ['title' => 'شرح تطبيقات الذكاء الاصطناعي للموبايل', 'publishedAt' => Carbon::now()->subDays(7)->setHour(20)->toIso8601String()],
                            'statistics' => ['viewCount' => '4500', 'likeCount' => '400', 'commentCount' => '50'],
                            'contentDetails' => ['duration' => 'PT6M20S'],
                        ],
                        [
                            'id' => 'm3',
                            'snippet' => ['title' => 'أفضل تطبيقات الإنتاجية 2026', 'publishedAt' => Carbon::now()->subDays(14)->setHour(19)->toIso8601String()],
                            'statistics' => ['viewCount' => '3200', 'likeCount' => '250', 'commentCount' => '30'],
                            'contentDetails' => ['duration' => 'PT7M10S'],
                        ],
                    ],
                ], 200);
            },
            'www.youtube.com/oembed*' => Http::response(['title' => 'درس Laravel المتقدم', 'author_name' => 'Academy'], 200),
            'www.youtube.com/watch*' => Http::response('<html><body>No captions</body></html>', 200),
        ]);

        // 1. Launch Co-Pilot Campaign
        $create = $this->postJson('/api/copilot', [
            'title' => 'الوصول لـ 1500 مشترك',
            'domain' => 'content',
            'objective' => 'subscribers',
            'source_identifier' => '@mychannel',
            'competitor_sources' => ['@rivalchannel'],
            'target_gain' => 1000,
            'duration_days' => 30,
        ]);

        $create->assertStatus(201);
        $campaignId = $create->json('data.id');

        // 2. Fetch Dashboard & verify 48h Rescue (3 alt titles), Topic DNA (best length + peak hour), Competitor Gap & Budget Sync
        $dash = $this->getJson("/api/copilot/{$campaignId}");
        $dash->assertStatus(200)
            ->assertJsonPath('data.insights.latest_video_check.status', 'rescue')
            ->assertJsonPath('data.insights.budget_sync.total_expenses', 1000);

        $this->assertCount(3, $dash->json('data.insights.latest_video_check.alternative_titles'));
        $this->assertNotEmpty($dash->json('data.insights.dna.best_length_label'));
        $this->assertNotEmpty($dash->json('data.insights.dna.peak_hour'));
        $this->assertNotEmpty($dash->json('data.insights.competitor_gaps'));

        // 3. Test Dynamic Pace Coach when behind schedule
        $camp = GrowthCampaign::find($campaignId);
        $camp->update(['start_date' => Carbon::today()->subDays(15)->toDateString()]);
        $behindDash = $this->getJson("/api/copilot/{$campaignId}")->assertStatus(200);
        $this->assertEquals('behind', $behindDash->json('data.pace.status_badge'));
        $this->assertNotEmpty($behindDash->json('data.coach.adjusted_plan'));

        // 4. Test Study Video Summarizer + Spaced Repetition (3, 7, 21 days)
        $sumRes = $this->postJson('/api/copilot/study/summarize', [
            'video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            'notes' => "أهم قاعدة في البرمجة هي تقسيم المشكلة.\nلازم نكتب اختبارات تلقائية لكل ميزة.\nالخلاصة: الكود النظيف يسهل التوسع.",
        ]);
        $sumRes->assertStatus(200)->assertJsonPath('data.title', 'درس Laravel المتقدم');
        $this->assertNotEmpty($sumRes->json('data.key_points'));

        $srRes = $this->postJson('/api/copilot/study/spaced-repetition', ['title' => 'درس Laravel المتقدم']);
        $srRes->assertStatus(201);
        $this->assertCount(3, $srRes->json('data.tasks'));

        // 5. Test Daily Background Sync command
        $this->artisan('copilot:sync-daily')->assertExitCode(0);
    }
}
