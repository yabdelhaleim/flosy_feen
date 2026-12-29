<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Goal;
use App\Models\GoalReward;
use App\Models\GoalTask;
use App\Services\GoalService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class GoalController extends Controller
{
    public function __construct(protected GoalService $goalService)
    {
    }

    public function index(Request $request)
    {
        $userId = $request->user()->id;
        $goals = Goal::where('user_id', $userId)
            ->withCount([
                'tasks',
                'tasks as completed_tasks_count' => fn ($q) => $q->where('status', 'completed'),
            ])
            ->orderBy('created_at', 'desc')
            ->get();

        $todayTasks = GoalTask::where('user_id', $userId)
            ->where('scheduled_date', '<=', Carbon::today()->toDateString())
            ->where('status', '!=', 'completed')
            ->with('goal:id,title,domain')
            ->orderBy('scheduled_date', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => [
                'goals' => $goals,
                'today_tasks' => $todayTasks,
                'stats' => $this->goalService->getDashboardStats($userId),
                'patterns' => $this->goalService->detectPatterns($userId),
                'playbooks' => $this->goalService->getPlaybooks(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'domain' => 'nullable|string|max:50',
            'total_hours' => 'required|numeric|min:1|max:5000',
            'daily_minutes' => 'nullable|integer|min:5|max:720',
            'start_date' => 'nullable|date',
            'deadline' => 'required|date|after_or_equal:today',
            'target_amount' => 'nullable|numeric|min:0',
        ]);

        $goal = Goal::create([
            'user_id' => $request->user()->id,
            'title' => $validated['title'],
            'domain' => $validated['domain'] ?? 'general',
            'total_hours' => $validated['total_hours'],
            'daily_minutes' => $validated['daily_minutes'] ?? 30,
            'start_date' => $validated['start_date'] ?? Carbon::today()->toDateString(),
            'deadline' => $validated['deadline'],
            'target_amount' => $validated['target_amount'] ?? null,
            'status' => 'active',
        ]);

        $this->goalService->generateTasksForGoal($goal);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء الهدف وتقسيمه بالهندسة العكسية بنجاح 🎯',
            'data' => $goal->load('tasks'),
        ], 201);
    }

    public function show(Request $request, int $id)
    {
        $goal = Goal::where('user_id', $request->user()->id)
            ->with('tasks')
            ->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => [
                'goal' => $goal,
                'patterns' => $this->goalService->detectPatterns($request->user()->id),
            ],
        ]);
    }

    public function destroy(Request $request, int $id)
    {
        $goal = Goal::where('user_id', $request->user()->id)->findOrFail($id);
        $goal->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الهدف بنجاح',
        ]);
    }

    public function rebalance(Request $request, int $id)
    {
        $goal = Goal::where('user_id', $request->user()->id)->findOrFail($id);
        $movedCount = $this->goalService->rebalanceGoal($goal);

        return response()->json([
            'status' => 'success',
            'message' => $movedCount > 0
                ? "تم إعادة توزيع {$movedCount} مهمة فائتة بذكاء على الأيام القادمة 🔄"
                : 'خطة الهدف منتظمة ولا توجد مهام متأخرة!',
            'data' => $goal->load('tasks'),
        ]);
    }

    public function completeTask(Request $request, int $taskId)
    {
        $task = GoalTask::where('user_id', $request->user()->id)->findOrFail($taskId);
        $task->update([
            'status' => 'completed',
            'completed_at' => Carbon::now(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => "عاش! كسبت {$task->xp_earned} XP ⚡",
            'data' => $task,
        ]);
    }

    public function postponeTask(Request $request, int $taskId)
    {
        $task = GoalTask::where('user_id', $request->user()->id)->findOrFail($taskId);
        $task->update([
            'status' => 'postponed',
            'postpone_count' => $task->postpone_count + 1,
            'scheduled_date' => Carbon::parse($task->scheduled_date)->addDay()->toDateString(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => $task->postpone_count >= 3
                ? 'المهمة دي اتأجلت 3 مرات! تحب نقسمها لـ 3 خطوات صغيرة؟ 🧊'
                : 'تم تأجيل المهمة ليوم غد',
            'data' => $task,
        ]);
    }

    public function splitTask(Request $request, int $taskId)
    {
        $task = GoalTask::where('user_id', $request->user()->id)->findOrFail($taskId);
        $subTasks = $this->goalService->splitTask($task);

        return response()->json([
            'status' => 'success',
            'message' => 'تم كسر المماطلة وتقسيم المهمة لـ 3 خطوات صغيرة 🧊',
            'data' => $subTasks,
        ]);
    }

    public function weeklyReview(Request $request)
    {
        $userId = $request->user()->id;
        $rewards = GoalReward::where('user_id', $userId)->orderBy('xp_required', 'asc')->get();

        return response()->json([
            'status' => 'success',
            'data' => [
                'review' => $this->goalService->getWeeklyReview($userId),
                'stats' => $this->goalService->getDashboardStats($userId),
                'rewards' => $rewards,
            ],
        ]);
    }

    public function storeReward(Request $request)
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'xp_required' => 'required|integer|min:10|max:100000',
        ]);

        $reward = GoalReward::create([
            'user_id' => $request->user()->id,
            'title' => $validated['title'],
            'xp_required' => $validated['xp_required'],
        ]);

        return response()->json([
            'status' => 'success',
            'data' => $reward,
        ], 201);
    }

    public function claimReward(Request $request, int $id)
    {
        $reward = GoalReward::where('user_id', $request->user()->id)->findOrFail($id);
        $reward->update([
            'is_claimed' => true,
            'claimed_at' => Carbon::now(),
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'مبروك! استمتع بمكافأتك 🏆',
            'data' => $reward,
        ]);
    }
}