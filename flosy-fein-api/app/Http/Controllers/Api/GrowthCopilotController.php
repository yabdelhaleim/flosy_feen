<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GrowthCampaign;
use App\Services\GrowthCopilotService;
use App\Services\StudySummarizerService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class GrowthCopilotController extends Controller
{
    public function __construct(
        protected GrowthCopilotService $copilotService,
        protected StudySummarizerService $studyService
    ) {
    }

    public function index(Request $request)
    {
        $campaigns = GrowthCampaign::where('user_id', $request->user()->id)
            ->orderBy('created_at', 'desc')
            ->get()
            ->map(function (GrowthCampaign $c) {
                return [
                    'campaign' => $c,
                    'pace' => $this->copilotService->computePaceMetrics($c),
                ];
            });

        return response()->json([
            'status' => 'success',
            'data' => $campaigns,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:200',
            'domain' => ['required', 'string', Rule::in(['content', 'coding', 'business', 'study', 'finance'])],
            'objective' => ['required', 'string', Rule::in(['subscribers', 'views', 'engagement', 'commits', 'revenue', 'lessons', 'savings'])],
            'source_identifier' => 'nullable|string|max:200',
            'competitor_sources' => 'nullable|array|max:3',
            'competitor_sources.*' => 'string|max:200',
            'baseline_value' => 'nullable|numeric|min:0',
            'target_gain' => 'required|numeric|min:1|max:100000000',
            'duration_days' => 'required|integer|min:7|max:365',
        ]);

        try {
            $campaign = $this->copilotService->createCampaign($request->user(), $validated);

            return response()->json([
                'status' => 'success',
                'message' => 'تم إطلاق خطة النمو الذكية وربط المتابعة اليومية 🚀',
                'data' => $campaign,
            ], 201);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        } catch (\RuntimeException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function show(Request $request, int $id)
    {
        $campaign = GrowthCampaign::where('user_id', $request->user()->id)->findOrFail($id);
        $dashboard = $this->copilotService->getCampaignDashboard($request->user(), $campaign);

        return response()->json([
            'status' => 'success',
            'data' => $dashboard,
        ]);
    }

    public function sync(Request $request, int $id)
    {
        $validated = $request->validate([
            'manual_value' => 'nullable|numeric|min:0|max:1000000000',
        ]);

        $campaign = GrowthCampaign::where('user_id', $request->user()->id)->findOrFail($id);

        try {
            $result = $this->copilotService->syncCampaign(
                $request->user(),
                $campaign,
                isset($validated['manual_value']) ? (float) $validated['manual_value'] : null
            );

            return response()->json([
                'status' => 'success',
                'message' => 'تم تحديث الأرقام وحساب الخطة اليومية ⚡',
                'data' => $result,
            ]);
        } catch (\InvalidArgumentException | \RuntimeException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        } catch (\Throwable) {
            return response()->json([
                'status' => 'error',
                'message' => 'تعذر سحب الأرقام، تأكد من الرابط أو حدّث الرقم يدوياً.',
            ], 422);
        }
    }

    public function actionToGoal(Request $request, int $id)
    {
        $validated = $request->validate([
            'title' => 'required|string|min:3|max:200',
        ]);

        $campaign = GrowthCampaign::where('user_id', $request->user()->id)->findOrFail($id);
        $goal = $this->copilotService->convertActionToGoal($request->user(), $campaign, $validated['title']);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحويل توصية النهاردة إلى مهمة في قسم أهدافي 🎯',
            'data' => $goal,
        ], 201);
    }

    public function destroy(Request $request, int $id)
    {
        $campaign = GrowthCampaign::where('user_id', $request->user()->id)->findOrFail($id);
        $campaign->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف خطة النمو',
        ]);
    }

    public function summarizeStudyVideo(Request $request)
    {
        $validated = $request->validate([
            'video_url' => 'nullable|string|max:250',
            'notes' => 'nullable|string|max:12000',
        ]);

        if (empty($validated['video_url']) && empty($validated['notes'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'أدخل رابط فيديو يوتيوب أو الصق ملاحظات الدرس للتلخيص',
            ], 422);
        }

        try {
            $summary = $this->studyService->summarize(
                $request->user(),
                $validated['video_url'] ?? null,
                $validated['notes'] ?? null
            );

            return response()->json([
                'status' => 'success',
                'data' => $summary,
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    public function scheduleSpacedRepetition(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|min:2|max:180',
        ]);

        $goal = $this->studyService->scheduleSpacedRepetition($request->user(), $validated['title']);

        return response()->json([
            'status' => 'success',
            'message' => 'تمت جدولة مراجعة الدرس تلقائياً بعد (3، 7، 21 يوم) 📚',
            'data' => $goal,
        ], 201);
    }
}
