<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ContentRecommendation;
use App\Models\Goal;
use App\Models\GoalTask;
use App\Models\PlatformConnection;
use App\Services\Intelligence\ArabicTopicNlpService;
use App\Services\Intelligence\PreferenceWeightService;
use App\Services\Intelligence\PublicOutcomeEvaluatorService;
use App\Services\Intelligence\RecommendationMatcherService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class ContentRecommendationController extends Controller
{
    public function __construct(
        protected ArabicTopicNlpService $nlp,
        protected RecommendationMatcherService $matcher,
        protected PreferenceWeightService $preferences,
        protected PublicOutcomeEvaluatorService $evaluator
    ) {
    }

    /**
     * List the authenticated creator's recommendation ledger.
     */
    public function index(Request $request)
    {
        $status = $request->query('status');
        $query = ContentRecommendation::where('user_id', $request->user()->id)
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc');

        if (is_string($status) && in_array($status, ContentRecommendation::STATUSES, true)) {
            $query->where('status', $status);
        }

        return response()->json([
            'status' => 'success',
            'data'   => $query->limit(50)->get(),
        ]);
    }

    /**
     * Create and immediately save a strategy brief or Studio idea into the user's ledger.
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'platform'               => ['nullable', 'string', Rule::in(['youtube', 'instagram', 'facebook', 'tiktok'])],
            'target_format'          => ['required', 'string', Rule::in(['short', 'shorts', 'long', 'reel', 'carousel', 'video', 'static'])],
            'duration_bucket'        => 'nullable|string|max:32',
            'topic_label'            => 'required|string|min:2|max:255',
            'edited_title'           => 'nullable|string|max:255',
            'angle_tag'              => 'nullable|string|max:40',
            'hook_pattern'           => 'nullable|string|max:64',
            'title_candidates_json'  => 'nullable|array',
            'script_outline_json'    => 'nullable|array',
            'opportunity_score'      => 'nullable|numeric|min:0|max:100',
            'confidence_score'       => 'nullable|integer|min:0|max:100',
            'reasons_json'           => 'nullable|array',
            'platform_connection_id' => 'nullable|integer',
        ]);

        $userId = (int) $request->user()->id;
        $platform = $validated['platform'] ?? 'youtube';
        $format = $validated['target_format'] === 'shorts' ? 'short' : $validated['target_format'];

        $connId = null;
        if (!empty($validated['platform_connection_id'])) {
            $conn = PlatformConnection::where('id', (int) $validated['platform_connection_id'])
                ->where('user_id', $userId)
                ->where('platform', $platform)
                ->firstOrFail();
            $connId = $conn->id;
        }

        $titleForTokens = ($validated['edited_title'] ?? null)
            ?: ($validated['title_candidates_json'][0]['title'] ?? $validated['topic_label']);
        $parsed = $this->nlp->extractContentTokens($titleForTokens);

        $rec = ContentRecommendation::create([
            'user_id'                => $userId,
            'platform_connection_id' => $connId,
            'platform'               => $platform,
            'target_format'          => $format,
            'duration_bucket'        => $validated['duration_bucket'] ?? ($format === 'short' ? '35-55s' : '6-10m'),
            'topic_label'            => $validated['topic_label'],
            'edited_title'           => $validated['edited_title'] ?? null,
            'tokens_json'            => ['unigrams' => $parsed['unigrams'], 'bigrams' => $parsed['bigrams']],
            'angle_tag'              => $validated['angle_tag'] ?? $parsed['angle_tag'],
            'hook_pattern'           => $validated['hook_pattern'] ?? null,
            'title_candidates_json'  => $validated['title_candidates_json'] ?? null,
            'script_outline_json'    => $validated['script_outline_json'] ?? null,
            'strategy_version'       => 'v2',
            'opportunity_score'      => $validated['opportunity_score'] ?? null,
            'confidence_score'       => $validated['confidence_score'] ?? null,
            'predicted_z_log'        => isset($validated['opportunity_score']) ? round((((float) $validated['opportunity_score'] / 100.0) * 2.0) - 0.5, 3) : null,
            'reasons_json'           => $validated['reasons_json'] ?? null,
            'status'                 => 'saved',
            'feedback_action_at'     => Carbon::now('UTC'),
        ]);

        return response()->json([
            'status'  => 'success',
            'message' => 'تم حفظ التوصية في سجل أفكارك ⭐',
            'data'    => $rec,
        ], 201);
    }

    /**
     * Save (bookmark) an existing recommendation owned by the user.
     */
    public function save(Request $request, int $id)
    {
        $validated = $request->validate([
            'edited_title' => 'nullable|string|max:255',
        ]);

        $rec = ContentRecommendation::where('user_id', $request->user()->id)->findOrFail($id);
        $rec->status = 'saved';
        $rec->feedback_action_at = Carbon::now('UTC');
        if (!empty($validated['edited_title'])) {
            $rec->edited_title = $validated['edited_title'];
        }
        $rec->save();

        return response()->json([
            'status'  => 'success',
            'message' => 'تم حفظ التوصية بنجاح ⭐',
            'data'    => $rec,
        ]);
    }

    /**
     * Reject an existing recommendation owned by the user with an optional structured reason.
     * Rejection is a user-preference signal ONLY; actual_z_log_7d stays strictly null.
     */
    public function reject(Request $request, int $id)
    {
        $validated = $request->validate([
            'rejection_reason' => ['nullable', 'string', Rule::in(ContentRecommendation::REJECTION_REASONS)],
        ]);

        $rec = ContentRecommendation::where('user_id', $request->user()->id)->findOrFail($id);
        $rec->status = 'rejected';
        $rec->rejection_reason = $validated['rejection_reason'] ?? $rec->rejection_reason ?? 'other';
        $rec->feedback_action_at = Carbon::now('UTC');
        $rec->candidate_match_ids_json = null;
        $rec->save();

        return response()->json([
            'status'  => 'success',
            'message' => 'تم تجاهل التوصية ولن تتكرر بنفس الزاوية.',
            'data'    => $rec,
        ]);
    }

    /**
     * Scan user's published content for assisted recommendation match candidates (never silent auto-link).
     */
    public function scanMatches(Request $request)
    {
        $result = $this->matcher->findCandidatesForUser((int) $request->user()->id);

        return response()->json([
            'status' => 'success',
            'data'   => $result,
        ]);
    }

    /**
     * Confirm user's explicit selection linking a recommendation to a published ContentItem.
     */
    public function confirmMatch(Request $request, int $id)
    {
        $validated = $request->validate([
            'content_item_id' => 'required|integer|min:1',
        ]);

        $userId = (int) $request->user()->id;
        $linked = $this->matcher->confirmMatch($userId, $id, (int) $validated['content_item_id']);
        $this->evaluator->evaluatePendingOutcomes($userId);

        return response()->json([
            'status'  => 'success',
            'message' => 'تم ربط الفيديو المنشور بالتوصية بنجاح ✅',
            'data'    => $linked->fresh('linkedContentItem'),
        ]);
    }

    /**
     * Dismiss assisted match candidates without linking.
     */
    public function dismissMatch(Request $request, int $id)
    {
        $rec = $this->matcher->dismissCandidates((int) $request->user()->id, $id);

        return response()->json([
            'status' => 'success',
            'data'   => $rec,
        ]);
    }

    /**
     * Return strictly separated Creator Preference Signals, Measured Audience Outcomes, and Pending Confirmations.
     */
    public function feedbackSummary(Request $request)
    {
        $userId = (int) $request->user()->id;
        $pending = ContentRecommendation::where('user_id', $userId)
            ->whereIn('status', ['saved', 'goal_created'])
            ->whereNull('linked_content_item_id')
            ->whereNotNull('candidate_match_ids_json')
            ->orderBy('id', 'desc')
            ->limit(10)
            ->get();

        return response()->json([
            'status' => 'success',
            'data'   => [
                'preferences'           => $this->preferences->computeUserPreferenceProfile($userId),
                'audience_outcomes'     => $this->preferences->computeAudienceOutcomeProfile($userId),
                'pending_confirmations' => $pending,
            ],
        ]);
    }

    /**
     * Convert a user-owned recommendation into an executable Goal and persist goal_id linkage.
     */
    public function convertToGoal(Request $request, int $id)
    {
        $validated = $request->validate([
            'title' => 'nullable|string|min:3|max:200',
        ]);

        $user = $request->user();

        $result = DB::transaction(function () use ($user, $id, $validated) {
            $rec = ContentRecommendation::where('user_id', $user->id)
                ->where('id', $id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($rec->goal_id !== null) {
                $existingGoal = Goal::where('user_id', $user->id)->find($rec->goal_id);
                if ($existingGoal) {
                    return ['recommendation' => $rec, 'goal' => $existingGoal->load('tasks'), 'already_linked' => true];
                }
            }

            $title = $validated['title']
                ?? $rec->edited_title
                ?? ($rec->title_candidates_json[0]['title'] ?? $rec->topic_label);

            $isShort = in_array($rec->target_format, ['short', 'shorts', 'reel'], true);
            $goal = Goal::create([
                'user_id'       => $user->id,
                'title'         => 'إنتاج: ' . mb_substr((string) $title, 0, 180),
                'domain'        => 'content',
                'total_hours'   => $isShort ? 2 : 5,
                'daily_minutes' => $isShort ? 30 : 60,
                'start_date'    => Carbon::today()->toDateString(),
                'deadline'      => Carbon::today()->addDays(4)->toDateString(),
                'status'        => 'active',
            ]);

            $steps = [
                ['title' => "كتابة الهوك والسكريبت — {$title}", 'minutes' => 30, 'day' => 0],
                ['title' => "تجهيز اللقطات والتصوير / التسجيل — {$title}", 'minutes' => 45, 'day' => 1],
                ['title' => "المونتاج وإضافة المؤثرات — {$title}", 'minutes' => 60, 'day' => 2],
                ['title' => "تصميم الصورة المصغرة (Thumbnail) والنشر — {$title}", 'minutes' => 30, 'day' => 3],
                ['title' => "تحليل أول 24 ساعة وتعديل العنوان لو لزم — {$title}", 'minutes' => 15, 'day' => 4],
            ];

            foreach ($steps as $step) {
                GoalTask::create([
                    'goal_id'          => $goal->id,
                    'user_id'          => $user->id,
                    'title'            => $step['title'],
                    'duration_minutes' => $step['minutes'],
                    'scheduled_date'   => Carbon::today()->addDays($step['day'])->toDateString(),
                    'status'           => 'pending',
                    'xp_earned'        => max(15, (int) round($step['minutes'] / 2)),
                ]);
            }

            $rec->goal_id = $goal->id;
            $rec->status = 'goal_created';
            $rec->save();

            return [
                'recommendation' => $rec->fresh(),
                'goal'           => $goal->load('tasks'),
                'already_linked' => false,
            ];
        });

        return response()->json([
            'status'  => 'success',
            'message' => 'تم تحويل التوصية لهدف بخطوات الإنتاج وربطها بالسجل! 🎯',
            'data'    => $result,
        ], $result['already_linked'] ? 200 : 201);
    }
}
