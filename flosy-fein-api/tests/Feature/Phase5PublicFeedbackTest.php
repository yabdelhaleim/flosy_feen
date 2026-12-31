<?php

namespace Tests\Feature;

use App\Jobs\EvaluatePublicOutcomeJob;
use App\Models\ContentItem;
use App\Models\ContentMetricSnapshot;
use App\Models\ContentRecommendation;
use App\Models\PlatformConnection;
use App\Models\User;
use App\Services\Intelligence\PublicOutcomeEvaluatorService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Phase5PublicFeedbackTest extends TestCase
{
    use RefreshDatabase;

    public function test_1_assisted_matcher_never_auto_links_and_confirm_evaluates_7d_outcome(): void
    {
        $user = User::create(['name' => 'P5User', 'email' => 'p5_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $conn = PlatformConnection::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'external_account_id' => 'UCp50000000000000000001',
            'auth_mode' => 'public_handle', 'status' => 'active',
        ]);

        // Historical 7d milestone baseline items (views ~ 1500..2200)
        $now = Carbon::now('UTC');
        foreach ([1500, 1800, 2000, 2200] as $k => $v7) {
            $hist = ContentItem::create([
                'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
                'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3',
                'external_account_id' => $conn->external_account_id, 'format' => 'long',
                'external_id' => "p5_hist_{$k}", 'url' => "https://youtube.com/watch?v=p5_hist_{$k}",
                'title_or_caption' => "موضوع عام {$k}", 'published_at' => $now->copy()->subDays(20 + $k),
                'latest_views' => $v7,
            ]);
            ContentMetricSnapshot::create([
                'content_item_id' => $hist->id, 'snapshot_type' => 'milestone', 'milestone_label' => '7d',
                'target_offset_sec' => 100, 'idempotency_key' => 'milestone:youtube_data_v3:7d',
                'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
                'seconds_since_publish' => 604900, 'captured_at' => $now->copy()->subDays(13 + $k), 'views' => $v7,
            ]);
        }

        $rec = ContentRecommendation::create([
            'user_id'           => $user->id,
            'platform'          => 'youtube',
            'target_format'     => 'long',
            'topic_label'       => 'أتمتة المهام بـLaravel',
            'edited_title'      => '5 أخطاء في أتمتة المهام بـLaravel',
            'angle_tag'         => 'mistakes_warning',
            'opportunity_score' => 75.0,
            'predicted_z_log'   => 1.0,
            'status'            => 'saved',
        ]);
        $rec->forceFill(['created_at' => $now->copy()->subDays(10)])->save();

        // Matching published ContentItem with strong 7d views (9500)
        $published = ContentItem::create([
            'user_id' => $user->id, 'platform_connection_id' => $conn->id, 'platform' => 'youtube',
            'ownership_scope' => 'owned', 'discovery_source' => 'youtube_data_v3',
            'external_account_id' => $conn->external_account_id, 'format' => 'long',
            'external_id' => 'p5_pub_1', 'url' => 'https://youtube.com/watch?v=p5_pub_1',
            'title_or_caption' => 'أخطاء أتمتة المهام باستخدام Laravel للمبتدئين',
            'published_at' => $now->copy()->subDays(8),
            'latest_views' => 9500,
        ]);
        ContentMetricSnapshot::create([
            'content_item_id' => $published->id, 'snapshot_type' => 'milestone', 'milestone_label' => '7d',
            'target_offset_sec' => 50, 'idempotency_key' => 'milestone:youtube_data_v3:7d',
            'source_mode' => 'youtube_data_v3', 'metric_schema_version' => 'v1',
            'seconds_since_publish' => 604850, 'captured_at' => $now->copy()->subDay(), 'views' => 9500,
        ]);

        Sanctum::actingAs($user);

        // 1. Scan finds candidate WITHOUT silently linking
        $scan = $this->postJson('/api/studio/recommendations/scan-matches')->assertStatus(200);
        $this->assertSame(1, $scan->json('data.recommendations_with_candidates'));

        $afterScan = $rec->fresh();
        $this->assertNull($afterScan->linked_content_item_id);
        $this->assertSame('saved', $afterScan->status);
        $this->assertNotEmpty($afterScan->candidate_match_ids_json);
        $this->assertSame($published->id, $afterScan->candidate_match_ids_json[0]['content_item_id']);

        // 2. Explicit user confirmation links & evaluates 7d actual_z_log_7d
        $confirm = $this->postJson("/api/studio/recommendations/{$rec->id}/confirm-match", [
            'content_item_id' => $published->id,
        ])->assertStatus(200);

        $linked = $confirm->json('data');
        $this->assertSame('published', $linked['status']);
        $this->assertSame('assisted_confirmed', $linked['match_method']);
        $this->assertSame($published->id, $linked['linked_content_item_id']);
        $this->assertNull($linked['candidate_match_ids_json']);
        $this->assertGreaterThan(0.0, (float) $linked['actual_z_log_7d']);
    }

    public function test_2_rejection_updates_preferences_only_and_never_contaminates_audience_outcomes(): void
    {
        $user = User::create(['name' => 'Sep', 'email' => 'sep_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        Sanctum::actingAs($user);

        $recSaved = ContentRecommendation::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'target_format' => 'long',
            'topic_label' => 'موضوع مقبول', 'angle_tag' => 'case_study_experiment', 'status' => 'saved',
        ]);

        $recRejected = ContentRecommendation::create([
            'user_id' => $user->id, 'platform' => 'youtube', 'target_format' => 'short',
            'topic_label' => 'موضوع مرفوض', 'angle_tag' => 'comparison_versus', 'status' => 'suggested',
        ]);

        $this->postJson("/api/studio/recommendations/{$recRejected->id}/reject", [
            'rejection_reason' => 'not_my_style',
        ])->assertStatus(200);

        $rejFresh = $recRejected->fresh();
        $this->assertSame('rejected', $rejFresh->status);
        $this->assertSame('not_my_style', $rejFresh->rejection_reason);
        $this->assertNull($rejFresh->actual_z_log_7d);
        $this->assertNull($rejFresh->outcome_evaluated_at);

        // Running evaluator MUST ignore rejected items
        app(PublicOutcomeEvaluatorService::class)->evaluatePendingOutcomes($user->id);
        $this->assertNull($recRejected->fresh()->actual_z_log_7d);

        $summary = $this->getJson('/api/studio/recommendations/feedback-summary')->assertStatus(200);
        $this->assertSame(2, $summary->json('data.preferences.total_decisions'));
        $this->assertSame(1, $summary->json('data.preferences.accepted_count'));
        $this->assertSame(1, $summary->json('data.preferences.rejected_count'));
        $this->assertSame(1, $summary->json('data.preferences.rejection_reasons.not_my_style'));

        // Audience outcomes MUST remain 0 evaluated (never polluted by rejection!)
        $this->assertSame(0, $summary->json('data.audience_outcomes.evaluated_count'));
        $this->assertNull($summary->json('data.audience_outcomes.avg_actual_z_log_7d'));
    }

    public function test_3_kill_switch_and_idor_ownership_on_match_operations(): void
    {
        $userA = User::create(['name' => 'A5', 'email' => 'a5_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);
        $userB = User::create(['name' => 'B5', 'email' => 'b5_' . uniqid() . '@example.com', 'password' => bcrypt('pass')]);

        $recA = ContentRecommendation::create([
            'user_id' => $userA->id, 'platform' => 'youtube', 'target_format' => 'long',
            'topic_label' => 'فكرة خاصة', 'status' => 'saved',
            'candidate_match_ids_json' => [['content_item_id' => 99, 'title' => 'x', 'similarity' => 0.8]],
        ]);
        $itemB = ContentItem::create([
            'user_id' => $userB->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
            'discovery_source' => 'youtube_data_v3', 'format' => 'long', 'external_id' => 'b_vid_1',
            'url' => 'https://youtube.com/watch?v=b_vid_1', 'title_or_caption' => 'B Video',
            'published_at' => Carbon::now()->subDays(10), 'latest_views' => 5000,
        ]);

        // Cross-user IDOR blocked with 404
        Sanctum::actingAs($userB);
        $this->postJson("/api/studio/recommendations/{$recA->id}/confirm-match", ['content_item_id' => $itemB->id])->assertStatus(404);
        $this->postJson("/api/studio/recommendations/{$recA->id}/dismiss-match")->assertStatus(404);

        // User A cannot link User B's ContentItem
        Sanctum::actingAs($userA);
        $this->postJson("/api/studio/recommendations/{$recA->id}/confirm-match", ['content_item_id' => $itemB->id])->assertStatus(404);

        // Dismiss clears candidates cleanly
        $this->postJson("/api/studio/recommendations/{$recA->id}/dismiss-match")
            ->assertStatus(200)
            ->assertJsonPath('data.candidate_match_ids_json', null);

        // Kill-switch prevents background EvaluatePublicOutcomeJob when FEATURE_PUBLIC_FEEDBACK=false
        $itemA = ContentItem::create([
            'user_id' => $userA->id, 'platform' => 'youtube', 'ownership_scope' => 'owned',
            'discovery_source' => 'youtube_data_v3', 'format' => 'long', 'external_id' => 'a_vid_1',
            'url' => 'https://youtube.com/watch?v=a_vid_1', 'title_or_caption' => 'A Video',
            'published_at' => Carbon::now()->subDays(10), 'latest_views' => 5000,
        ]);
        $recPub = ContentRecommendation::create([
            'user_id' => $userA->id, 'platform' => 'youtube', 'target_format' => 'long',
            'topic_label' => 'فكرة منشورة', 'status' => 'published', 'linked_content_item_id' => $itemA->id,
        ]);

        Config::set('intelligence.public_feedback_enabled', false);
        (new EvaluatePublicOutcomeJob($userA->id))->handle(app(PublicOutcomeEvaluatorService::class));
        $this->assertNull($recPub->fresh()->actual_z_log_7d);
    }

    public function test_4_phase5_migration_rolls_back_cleanly_on_sqlite(): void
    {
        $path = 'database/migrations/2026_12_31_300001_add_phase5_feedback_columns_to_content_recommendations_table.php';
        $m = require base_path($path);
        $m->down();

        $this->assertFalse(Schema::hasColumns('content_recommendations', [
            'rejection_reason', 'feedback_action_at', 'candidate_match_ids_json',
            'match_confidence', 'predicted_z_log', 'actual_z_log_7d', 'outcome_evaluated_at',
        ]));

        $m->up();
        $this->assertTrue(Schema::hasColumns('content_recommendations', [
            'rejection_reason', 'feedback_action_at', 'candidate_match_ids_json',
            'match_confidence', 'predicted_z_log', 'actual_z_log_7d', 'outcome_evaluated_at',
        ]));
    }
}
