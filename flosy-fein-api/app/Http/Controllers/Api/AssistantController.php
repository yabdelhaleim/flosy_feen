<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AssistantMessage;
use App\Services\AssistantNlpEngine;
use App\Services\AssistantService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AssistantController extends Controller
{
    public function __construct(protected AssistantService $assistantService)
    {
    }

    public function history(Request $request)
    {
        return response()->json([
            'status' => 'success',
            'data'   => $this->assistantService->getHistory($request->user()),
        ]);
    }

    public function clearHistory(Request $request)
    {
        AssistantMessage::where('user_id', $request->user()->id)->delete();

        return response()->json([
            'status'  => 'success',
            'message' => 'تم بدء محادثة جديدة',
        ]);
    }

    public function chat(Request $request)
    {
        $validated = $request->validate([
            'message'             => 'required|string|max:1000',
            'context'             => 'nullable|array',
            'reply_to_message_id' => 'nullable|integer',
        ], [
            'message.required' => 'اكتب سؤالك أو طلبك أولاً',
            'message.max'      => 'الرسالة طويلة جداً',
        ]);

        $response = $this->assistantService->chat(
            $request->user(),
            $validated['message'],
            $validated['context'] ?? [],
            null,
            isset($validated['reply_to_message_id']) ? (int) $validated['reply_to_message_id'] : null
        );

        return response()->json([
            'status' => 'success',
            'data'   => $response,
        ]);
    }

    public function learn(Request $request)
    {
        $allowedIntents = array_keys(AssistantNlpEngine::INTENT_META);

        $validated = $request->validate([
            'phrase'       => 'nullable|string|max:500',
            'intent'       => ['nullable', 'string', Rule::in($allowedIntents)],
            'wrong_intent' => ['nullable', 'string', Rule::in($allowedIntents)],
            'alias'        => 'nullable|string|max:120',
            'category'     => 'nullable|string|in:food,transport,shopping,bills,housing,health,entertainment,other',
        ]);

        $response = $this->assistantService->learn($request->user(), $validated);

        return response()->json([
            'status' => 'success',
            'data'   => $response,
        ]);
    }

    public function execute(Request $request)
    {
        $validated = $request->validate([
            'type'       => 'required|string|in:create_goal,create_expense,update_expense,delete_expense,rebalance_goal,split_task,complete_task,schedule_spaced_repetition',
            'payload'    => 'required|array',
            'message_id' => 'nullable|integer',
        ]);

        try {
            $result = $this->assistantService->executeAction($request->user(), $validated);

            // تحديث حالة كارت الإذن في السجل المحفوظ حتى لا يظهر معلقاً بعد التحديث
            if (!empty($validated['message_id'])) {
                $msg = AssistantMessage::where('user_id', $request->user()->id)
                    ->where('id', (int) $validated['message_id'])
                    ->first();
                if ($msg) {
                    $meta = $msg->meta ?? [];
                    $meta['action_status'] = 'executed';
                    $meta['executed_redirect'] = [
                        'href'  => $result['redirect_href'] ?? '/plan',
                        'label' => $result['redirect_label'] ?? 'افتح الآن',
                    ];
                    $msg->update(['meta' => $meta]);
                }
            }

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
