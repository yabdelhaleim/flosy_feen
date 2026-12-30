<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ContentStudioService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ContentStudioController extends Controller
{
    public function __construct(protected ContentStudioService $studioService)
    {
    }

    /**
     * بحث ترندات وأفكار المحتوى وتوليد العناوين والهوكات بدون AI
     */
    public function research(Request $request)
    {
        $validated = $request->validate([
            'keyword' => 'required|string|min:2|max:100',
            'region'  => ['nullable', 'string', Rule::in(['EG', 'SA', 'AE', 'US', 'GLOBAL'])],
            'format'  => ['nullable', 'string', Rule::in(['all', 'shorts', 'long'])],
        ]);

        $data = $this->studioService->researchTopic(
            $request->user(),
            $validated['keyword'],
            $validated['region'] ?? 'EG',
            $validated['format'] ?? 'all'
        );

        return response()->json([
            'status' => 'success',
            'data'   => $data,
        ]);
    }

    /**
     * تحليل أي قناة يوتيوب وسحب أرقامها وأنجح فيديوهاتها
     */
    public function analyzeChannel(Request $request)
    {
        $validated = $request->validate([
            'channel' => 'required|string|min:3|max:200',
        ]);

        try {
            $data = $this->studioService->analyzeChannel($request->user(), $validated['channel']);

            return response()->json([
                'status' => 'success',
                'data'   => $data,
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status'  => 'error',
                'message' => $e->getMessage(),
            ], 422);
        } catch (\RuntimeException $e) {
            return response()->json([
                'status'  => 'error',
                'message' => $e->getMessage(),
            ], 404);
        }
    }

    /**
     * تقييم عنوان فيديو رياضياً (CTR Score)
     */
    public function scoreTitle(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|min:3|max:200',
        ]);

        return response()->json([
            'status' => 'success',
            'data'   => $this->studioService->scoreTitle($validated['title']),
        ]);
    }

    /**
     * تحويل فكرة محتوى إلى هدف عملي بخطوات الإنتاج في قسم أهدافي
     */
    public function convertToGoal(Request $request)
    {
        $validated = $request->validate([
            'title'  => 'required|string|min:3|max:200',
            'format' => ['nullable', 'string', Rule::in(['shorts', 'long'])],
        ]);

        $goal = $this->studioService->convertIdeaToGoal($request->user(), $validated);

        return response()->json([
            'status'  => 'success',
            'message' => 'تم تحويل الفكرة لهدف بخطوات الإنتاج في قسم أهدافي! 🎯',
            'data'    => $goal,
        ], 201);
    }
}
