<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AssistantService;
use Illuminate\Http\Request;

class AssistantController extends Controller
{
    public function __construct(protected AssistantService $assistantService)
    {
    }

    public function chat(Request $request)
    {
        $validated = $request->validate([
            'message' => 'required|string|max:1000',
            'context' => 'nullable|array',
        ], [
            'message.required' => 'اكتب سؤالك أو طلبك أولاً',
            'message.max'      => 'الرسالة طويلة جداً',
        ]);

        $response = $this->assistantService->chat(
            $request->user(),
            $validated['message'],
            $validated['context'] ?? []
        );

        return response()->json([
            'status' => 'success',
            'data'   => $response,
        ]);
    }

    public function execute(Request $request)
    {
        $validated = $request->validate([
            'type'    => 'required|string|in:create_goal,create_expense,rebalance_goal,split_task,complete_task,schedule_spaced_repetition',
            'payload' => 'required|array',
        ]);

        try {
            $result = $this->assistantService->executeAction($request->user(), $validated);
            return response()->json([
                'status'  => 'success',
                'message' => $result['message'],
                'data'    => $result,
            ]);
        } catch (\InvalidArgumentException $e) {
            return response()->json([
                'status'  => 'error',
                'message' => $e->getMessage(),
            ], 422);
        }
    }
}
