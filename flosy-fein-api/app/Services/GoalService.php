<?php

namespace App\Services;

use App\Models\Goal;
use App\Models\GoalReward;
use App\Models\GoalTask;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class GoalService
{
    public function __construct(protected DashboardService $dashboardService)
    {
    }

    /**
     * قوالب المجالات الجاهزة (Domain Playbooks) بدون أي تكلفة AI
     */
    public function getPlaybooks(): array
    {
        return [
            'coding' => [
                'name' => 'برمجة وتطوير',
                'icon' => '💻',
                'steps' => ['تجهيز البيئة والأساسيات', 'بناء الهيكل الأساسي', 'تطوير الميزة الرئيسية', 'اختبار وإصلاح الأخطاء', 'مراجعة الكود والتحسين'],
            ],
            'content' => [
                'name' => 'صناعة محتوى',
                'icon' => '🎬',
                'steps' => ['توليد الأفكار والسكريبت', 'التصوير أو التسجيل', 'المونتاج والتصميم', 'كتابة الوصف والنشر', 'تحليل التفاعل'],
            ],
            'business' => [
                'name' => 'بيزنس ومشاريع',
                'icon' => '💼',
                'steps' => ['دراسة السوق والمنافسين', 'تحديد العرض والسعر', 'تجهيز خطة التسويق', 'التواصل مع أول عملاء', 'مراجعة المبيعات'],
            ],
            'study' => [
                'name' => 'مذاكرة وكورسات',
                'icon' => '📚',
                'steps' => ['قراءة الملخص والفهم', 'مشاهدة الدرس وتدوين الملاحظات', 'حل تطبيق عملي', 'مراجعة سريعة', 'اختبار ذاتي'],
            ],
            'fitness' => [
                'name' => 'رياضة وصحة',
                'icon' => '🏋️',
                'steps' => ['إحماء وتجهيز', 'التمرين الأساسي', 'كارديو خفيف', 'تمدد واستشفاء', 'متابعة التغذية والماء'],
            ],
            'finance' => [
                'name' => 'ادخار واستثمار',
                'icon' => '💰',
                'steps' => ['مراجعة المصاريف اليومية', 'تحديد مبلغ الادخار', 'فصل مصروفات الرفاهية', 'تحديث رصيد الهدف', 'مراجعة أسبوعية'],
            ],
            'general' => [
                'name' => 'هدف عام',
                'icon' => '🎯',
                'steps' => ['تجهيز المتطلبات', 'تنفيذ الجزء الأول', 'تقدم متوسط', 'مراجعة وتعديل', 'اللمسات الأخيرة'],
            ],
        ];
    }

    /**
     * الهندسة العكسية: تقسيم الهدف تلقائياً إلى مهام يومية حتى الموعد النهائي
     */
    public function generateTasksForGoal(Goal $goal): void
    {
        DB::transaction(function () use ($goal) {
            $start = Carbon::parse($goal->start_date)->startOfDay();
            $end = Carbon::parse($goal->deadline)->startOfDay();
            $totalDays = max(1, $start->diffInDays($end) + 1);

            // حماية من إنشاء آلاف الصفوف عند اختيار موعد بعيد جداً (حد أقصى 180 مهمة مجدولة)
            $maxTasks = 180;
            $stepDays = $totalDays > $maxTasks ? (int) ceil($totalDays / $maxTasks) : 1;
            $sessionsCount = (int) ceil($totalDays / $stepDays);

            $totalMinutes = (int) round($goal->total_hours * 60);
            $minutesPerSession = max(10, (int) ceil($totalMinutes / $sessionsCount));

            $playbooks = $this->getPlaybooks();
            $steps = $playbooks[$goal->domain]['steps'] ?? $playbooks['general']['steps'];
            $stepCount = count($steps);

            $remainingMinutes = $totalMinutes;
            for ($i = 0; $i < $sessionsCount && $remainingMinutes > 0; $i++) {
                $dayOffset = min($totalDays - 1, $i * $stepDays);
                $date = $start->copy()->addDays($dayOffset)->toDateString();
                $duration = min($minutesPerSession, $remainingMinutes);
                $stepIndex = (int) floor(($i / $sessionsCount) * $stepCount);
                $stepTitle = $steps[min($stepIndex, $stepCount - 1)];

                GoalTask::create([
                    'goal_id' => $goal->id,
                    'user_id' => $goal->user_id,
                    'title' => "{$stepTitle} — {$goal->title} (جلسة " . ($i + 1) . ")",
                    'duration_minutes' => $duration,
                    'scheduled_date' => $date,
                    'status' => 'pending',
                    'xp_earned' => max(10, (int) round($duration / 3)),
                ]);

                $remainingMinutes -= $duration;
            }
        });
    }

    /**
     * إعادة التوزيع التلقائي (Auto-Rebalancer) للمهام الفائتة
     */
    public function rebalanceGoal(Goal $goal): int
    {
        return DB::transaction(function () use ($goal) {
            $today = Carbon::today()->toDateString();
            $end = Carbon::parse($goal->deadline)->startOfDay();
            if ($end->lt(Carbon::today())) {
                $end = Carbon::today()->addDays(7);
                $goal->update(['deadline' => $end->toDateString()]);
            }

            $overdueTasks = $goal->tasks()
                ->where('status', '!=', 'completed')
                ->where('scheduled_date', '<', $today)
                ->get();

            if ($overdueTasks->isEmpty()) {
                return 0;
            }

            $remainingDays = max(1, Carbon::today()->diffInDays($end) + 1);
            $count = 0;

            foreach ($overdueTasks as $index => $task) {
                $offset = $index % $remainingDays;
                $newDate = Carbon::today()->addDays($offset)->toDateString();
                $task->update([
                    'scheduled_date' => $newDate,
                    'status' => 'pending',
                ]);
                $count++;
            }

            return $count;
        });
    }

    /**
     * كاسر المماطلة (Procrastination Breaker): تقسيم المهمة لـ 3 خطوات صغيرة بدون تضخيم الـ XP
     */
    public function splitTask(GoalTask $task): array
    {
        return DB::transaction(function () use ($task) {
            $baseDuration = max(5, (int) floor($task->duration_minutes / 3));
            $xpPerPart = max(5, (int) ceil($task->xp_earned / 3));
            $subTasks = [];

            $labels = [
                'الخطوة 1 (بداية 5 دقايق): تجهيز وفتح ',
                'الخطوة 2 (التركيز): تنفيذ الجزء الأهم من ',
                'الخطوة 3 (الإغلاق): مراجعة وإنهاء ',
            ];

            foreach ($labels as $idx => $prefix) {
                $subTasks[] = GoalTask::create([
                    'goal_id' => $task->goal_id,
                    'user_id' => $task->user_id,
                    'title' => $prefix . $task->title,
                    'duration_minutes' => $idx === 0 ? 5 : $baseDuration,
                    'scheduled_date' => Carbon::today()->addDays($idx === 0 ? 0 : 1)->toDateString(),
                    'status' => 'pending',
                    'xp_earned' => $xpPerPart,
                ]);
            }

            $task->delete();

            return $subTasks;
        });
    }

    /**
     * كاشف الأنماط (Pattern Detector)
     */
    public function detectPatterns(int $userId): array
    {
        $completed = GoalTask::where('user_id', $userId)
            ->where('status', 'completed')
            ->whereNotNull('completed_at')
            ->get();

        $buckets = [
            'morning' => ['label' => 'الصباح (5 ص - 12 م)', 'count' => 0],
            'afternoon' => ['label' => 'الظهيرة (12 م - 5 م)', 'count' => 0],
            'evening' => ['label' => 'المساء (5 م - 10 م)', 'count' => 0],
            'night' => ['label' => 'الليل (10 م - 5 ص)', 'count' => 0],
        ];

        foreach ($completed as $task) {
            $hour = Carbon::parse($task->completed_at)->hour;
            if ($hour >= 5 && $hour < 12) {
                $buckets['morning']['count']++;
            } elseif ($hour >= 12 && $hour < 17) {
                $buckets['afternoon']['count']++;
            } elseif ($hour >= 17 && $hour < 22) {
                $buckets['evening']['count']++;
            } else {
                $buckets['night']['count']++;
            }
        }

        $bestBucket = collect($buckets)->sortByDesc('count')->first();
        $totalCompleted = $completed->count();
        $postponedTasks = GoalTask::where('user_id', $userId)
            ->where('postpone_count', '>=', 3)
            ->where('status', '!=', 'completed')
            ->count();

        $insight = $totalCompleted > 0
            ? "أفضل وقت لإنجازك هو {$bestBucket['label']} — ركز مهامك الصعبة في الوقت ده!"
            : "ابدأ بإنجاز أول مهمة عشان كاشف الأنماط يحدد أنسب وقت لتركيزك.";

        return [
            'best_time' => $bestBucket['label'],
            'total_completed' => $totalCompleted,
            'heavy_tasks_count' => $postponedTasks,
            'insight' => $insight,
            'buckets' => array_values($buckets),
        ];
    }

    /**
     * حساب الرصيد المتاح من نقاط الخبرة (المكتسب - المستبدل بالمكافآت)
     */
    public function getAvailableXp(int $userId): int
    {
        $earned = (int) GoalTask::where('user_id', $userId)
            ->where('status', 'completed')
            ->sum('xp_earned');

        $spent = (int) GoalReward::where('user_id', $userId)
            ->where('is_claimed', true)
            ->sum('xp_required');

        return max(0, $earned - $spent);
    }

    /**
     * الربط المالي (Financial-Goal Sync): حساب تأثير مصروفات "فلوسي فين" على تقريب الهدف
     */
    public function getFinancialSync(User $user, Goal $goal): ?array
    {
        if (!$goal->target_amount || $goal->target_amount <= 0) {
            return null;
        }

        $summary = $this->dashboardService->getSummary($user);
        $monthlySurplus = (float) ($summary['remaining']['both'] ?? 0);

        $discretionaryExpenses = (float) $user->expenses()
            ->whereYear('date', Carbon::now()->year)
            ->whereMonth('date', Carbon::now()->month)
            ->whereIn('category', ['food', 'entertainment', 'shopping'])
            ->sum('amount');

        $remainingAmount = max(0, (float) $goal->target_amount - (float) $goal->saved_amount);
        $dailySurplus = $monthlySurplus > 0 ? ($monthlySurplus / 30) : 0;
        $potentialExtraDailySaving = $discretionaryExpenses > 0 ? (($discretionaryExpenses * 0.25) / 30) : 0;

        $daysAtCurrentPace = ($dailySurplus > 0 && $remainingAmount > 0)
            ? (int) ceil($remainingAmount / $dailySurplus)
            : null;

        $daysWithCut = (($dailySurplus + $potentialExtraDailySaving) > 0 && $remainingAmount > 0)
            ? (int) ceil($remainingAmount / ($dailySurplus + $potentialExtraDailySaving))
            : null;

        $daysSaved = ($daysAtCurrentPace !== null && $daysWithCut !== null)
            ? max(0, $daysAtCurrentPace - $daysWithCut)
            : 0;

        $suggestedMonthlyCut = round($discretionaryExpenses * 0.25, 0);

        $advice = $remainingAmount <= 0
            ? 'مبروك! حققت المبلغ المالي المطلوب للهدف بالكامل 🎉'
            : ($suggestedMonthlyCut > 0 && $daysSaved > 0
                ? "لو وفرت 25% من مصاريف الرفاهية والأكل ({$suggestedMonthlyCut} ج.م/شهر)، هتوصل لهدفك بدري {$daysSaved} يوم!"
                : ($monthlySurplus > 0
                    ? "بناءً على المتبقي من مرتبك ({$monthlySurplus} ج.م)، تقدر تحقق المبلغ خلال {$daysAtCurrentPace} يوم."
                    : "حدد مرتبك الشهري في حسابي أو قلل مصاريفك لتسريع الوصول للمبلغ المستهدف."));

        return [
            'target_amount' => (float) $goal->target_amount,
            'saved_amount' => (float) $goal->saved_amount,
            'remaining_amount' => $remainingAmount,
            'monthly_surplus' => $monthlySurplus,
            'discretionary_expenses' => $discretionaryExpenses,
            'days_saved_if_cut' => $daysSaved,
            'advice' => $advice,
        ];
    }

    /**
     * إحصائيات لوحة الأهداف (Streak, XP, Available XP, Heatmap, Low Energy Task)
     */
    public function getDashboardStats(int $userId): array
    {
        $completedTasks = GoalTask::where('user_id', $userId)
            ->where('status', 'completed')
            ->get();

        $totalXp = (int) $completedTasks->sum('xp_earned');
        $availableXp = $this->getAvailableXp($userId);
        $level = (int) floor($totalXp / 100) + 1;

        $completedDates = $completedTasks->pluck('completed_at')
            ->filter()
            ->map(fn ($dt) => Carbon::parse($dt)->toDateString())
            ->unique()
            ->sortDesc()
            ->values();

        $streak = 0;
        $checkDate = Carbon::today();
        if (!$completedDates->contains($checkDate->toDateString())) {
            $checkDate = Carbon::yesterday();
        }
        while ($completedDates->contains($checkDate->toDateString())) {
            $streak++;
            $checkDate->subDay();
        }

        $heatmap = [];
        $countsByDate = $completedTasks->groupBy(fn ($t) => $t->completed_at ? Carbon::parse($t->completed_at)->toDateString() : $t->scheduled_date->toDateString())
            ->map->count();

        for ($i = 89; $i >= 0; $i--) {
            $d = Carbon::today()->subDays($i)->toDateString();
            $heatmap[] = [
                'date' => $d,
                'count' => $countsByDate->get($d, 0),
            ];
        }

        $lowEnergyTask = GoalTask::where('user_id', $userId)
            ->where('status', '!=', 'completed')
            ->orderBy('duration_minutes', 'asc')
            ->orderBy('scheduled_date', 'asc')
            ->first();

        return [
            'xp' => $totalXp,
            'available_xp' => $availableXp,
            'level' => $level,
            'streak' => $streak,
            'heatmap' => $heatmap,
            'low_energy_task' => $lowEnergyTask,
        ];
    }

    /**
     * المراجعة الأسبوعية الذكية (Weekly Auto-Review)
     */
    public function getWeeklyReview(int $userId): array
    {
        $weekStart = Carbon::today()->subDays(6)->startOfDay();
        $weekEnd = Carbon::today()->endOfDay();

        $tasks = GoalTask::where('user_id', $userId)
            ->whereBetween('scheduled_date', [$weekStart->toDateString(), $weekEnd->toDateString()])
            ->get();

        $total = $tasks->count();
        $completed = $tasks->where('status', 'completed');
        $completedCount = $completed->count();
        $rate = $total > 0 ? (int) round(($completedCount / $total) * 100) : 0;
        $totalMinutes = (int) $completed->sum('duration_minutes');
        $xpWeek = (int) $completed->sum('xp_earned');

        return [
            'period' => $weekStart->toDateString() . ' → ' . $weekEnd->toDateString(),
            'total_tasks' => $total,
            'completed_tasks' => $completedCount,
            'completion_rate' => $rate,
            'total_minutes' => $totalMinutes,
            'xp_earned' => $xpWeek,
            'patterns' => $this->detectPatterns($userId),
        ];
    }
}