<?php

namespace App\Services;

use App\Models\Goal;
use App\Models\GoalTask;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    public function getSummary(User $user, ?string $month = null): array
    {
        $today = Carbon::today();
        $todayStr = $today->toDateString();

        $targetDate = $month ? Carbon::parse($month . '-01') : Carbon::now();
        $year = $targetDate->year;
        $monthNum = $targetDate->month;

        $currentMonthExpenses = round((float) $user->expenses()
            ->whereYear('date', $year)
            ->whereMonth('date', $monthNum)
            ->sum('amount'), 2);

        $previousDate = $targetDate->copy()->subMonth();
        $previousMonthExpenses = round((float) $user->expenses()
            ->whereYear('date', $previousDate->year)
            ->whereMonth('date', $previousDate->month)
            ->sum('amount'), 2);

        $comparisonPercentage = 0;
        if ($previousMonthExpenses > 0) {
            $comparisonPercentage = round((($currentMonthExpenses - $previousMonthExpenses) / $previousMonthExpenses) * 100);
        }

        // الأقساط مشتقة من paid_at و due_date وليس من فلاج بصري قديم
        $paymentsQuery = DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereYear('installment_payments.due_date', $year)
            ->whereMonth('installment_payments.due_date', $monthNum);

        $upcomingInstallmentsTotal = round((float) (clone $paymentsQuery)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '>=', $todayStr)
            ->sum('installments.amount'), 2);

        $upcomingCount = (int) (clone $paymentsQuery)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '>=', $todayStr)
            ->count();

        $overdueInstallmentsTotal = round((float) DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '<', $todayStr)
            ->sum('installments.amount'), 2);

        $overdueCount = (int) DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '<', $todayStr)
            ->count();

        $paidInstallmentsTotal = round((float) (clone $paymentsQuery)
            ->whereNotNull('installment_payments.paid_at')
            ->sum('installments.amount'), 2);

        $salary = round((float) ($user->salary_amount ?? 0), 2);
        $totalCommitmentInstallments = round($upcomingInstallmentsTotal + $overdueInstallmentsTotal, 2);

        $remainingExpensesOnly     = round(max(0, $salary - $currentMonthExpenses), 2);
        $remainingInstallmentsOnly = round(max(0, $salary - $totalCommitmentInstallments), 2);
        $remainingBoth             = round(max(0, $salary - ($currentMonthExpenses + $totalCommitmentInstallments)), 2);

        $upcomingList = DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '>=', $todayStr)
            ->orderBy('installment_payments.due_date', 'asc')
            ->take(5)
            ->select(
                'installments.id as installment_id',
                'installments.title',
                'installments.amount',
                'installment_payments.id as payment_id',
                'installment_payments.due_date'
            )
            ->get();

        return [
            'month'  => $targetDate->format('Y-m'),
            'salary' => [
                'amount' => $salary,
                'day'    => $user->salary_day,
            ],
            'expenses' => [
                'total'                 => $currentMonthExpenses,
                'comparison_percentage' => $comparisonPercentage,
            ],
            'installments' => [
                'upcoming_count' => $upcomingCount,
                'upcoming_total' => $upcomingInstallmentsTotal,
                'overdue_count'  => $overdueCount,
                'overdue_total'  => $overdueInstallmentsTotal,
                'paid_total'     => $paidInstallmentsTotal,
            ],
            'remaining' => [
                'expenses_only'     => $remainingExpensesOnly,
                'installments_only' => $remainingInstallmentsOnly,
                'both'              => $remainingBoth,
            ],
            'upcoming_installments' => $upcomingList,
        ];
    }

    /**
     * مصدر الحقيقة الموحد (/api/summary): يرد على «تقدر تصرف كام النهاردة، وتعمل إيه»
     */
    public function getUnifiedSummary(User $user): array
    {
        $today = Carbon::today();
        $todayStr = $today->toDateString();
        $salary = round((float) ($user->salary_amount ?? 0), 2);
        $salaryDay = (int) ($user->salary_day ?: 25);

        // حساب بداية ونهاية الشهر المالي بناءً على يوم القبض
        $thisMonthPayday = $today->copy()->day(min($salaryDay, $today->daysInMonth));
        if ($today->lt($thisMonthPayday)) {
            $nextPayday = $thisMonthPayday->copy();
            $prevMonth = $today->copy()->subMonthNoOverflow();
            $fiscalStart = $prevMonth->copy()->day(min($salaryDay, $prevMonth->daysInMonth));
        } else {
            $fiscalStart = $thisMonthPayday->copy();
            $nextMonth = $today->copy()->addMonthNoOverflow();
            $nextPayday = $nextMonth->copy()->day(min($salaryDay, $nextMonth->daysInMonth));
        }

        $fiscalEnd = $nextPayday->copy()->subDay();
        $daysTotal = max(1, $fiscalStart->diffInDays($nextPayday));
        $daysRemaining = max(1, $today->diffInDays($nextPayday));

        $fiscalExpenses = round((float) $user->expenses()
            ->whereDate('date', '>=', $fiscalStart->toDateString())
            ->whereDate('date', '<=', $todayStr)
            ->sum('amount'), 2);

        $todayExpenses = round((float) $user->expenses()
            ->whereDate('date', $todayStr)
            ->sum('amount'), 2);

        $prevFiscalStart = $fiscalStart->copy()->subMonthNoOverflow();
        $prevFiscalEnd = $fiscalStart->copy()->subDay();
        $prevFiscalExpenses = round((float) $user->expenses()
            ->whereDate('date', '>=', $prevFiscalStart->toDateString())
            ->whereDate('date', '<=', $prevFiscalEnd->toDateString())
            ->sum('amount'), 2);
        $comparisonPercentage = $prevFiscalExpenses > 0
            ? round((($fiscalExpenses - $prevFiscalExpenses) / $prevFiscalExpenses) * 100)
            : 0;

        $expensesBeforeToday = round(max(0, $fiscalExpenses - $todayExpenses), 2);

        $upcomingInstallments = round((float) DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '>=', $todayStr)
            ->whereDate('installment_payments.due_date', '<=', $fiscalEnd->toDateString())
            ->sum('installments.amount'), 2);

        $overdueInstallments = round((float) DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '<', $todayStr)
            ->sum('installments.amount'), 2);

        $totalDueInstallments = round($upcomingInstallments + $overdueInstallments, 2);

        // حجز الهدف النشط إن وجد مبلغ مالي مستهدف
        $activeGoal = Goal::where('user_id', $user->id)
            ->where('status', 'active')
            ->withCount([
                'tasks',
                'tasks as completed_tasks_count' => fn ($q) => $q->where('status', 'completed'),
            ])
            ->latest()
            ->first();

        if ($activeGoal) {
            $activeGoal->completion_percentage = $activeGoal->tasks_count > 0
                ? (int) round(($activeGoal->completed_tasks_count / $activeGoal->tasks_count) * 100)
                : 0;
        }

        $goalReserve = 0.0;
        if ($activeGoal && $activeGoal->target_amount > 0) {
            $remainingGoalAmt = max(0, (float) $activeGoal->target_amount - (float) $activeGoal->saved_amount);
            $monthsLeft = max(1, (int) ceil(max(1, $today->diffInDays(Carbon::parse($activeGoal->deadline))) / 30));
            $goalReserve = round(min($remainingGoalAmt, $remainingGoalAmt / $monthsLeft), 2);
        }

        // المعادلة الموحدة للصافي واليومي
        $availableMonth = round($salary - ($fiscalExpenses + $totalDueInstallments + $goalReserve), 2);
        $availableStartOfToday = round($salary - ($expensesBeforeToday + $totalDueInstallments + $goalReserve), 2);
        $allowedToday = $salary > 0 ? round($availableStartOfToday / $daysRemaining, 2) : 0.0;
        $remainingToday = $salary > 0 ? round($allowedToday - $todayExpenses, 2) : 0.0;

        // أقرب الأقساط (المتأخرة + القادمة خلال 7 أيام)
        $next7Str = $today->copy()->addDays(7)->toDateString();
        $dueSoonItems = DB::table('installment_payments')
            ->join('installments', 'installment_payments.installment_id', '=', 'installments.id')
            ->where('installments.user_id', $user->id)
            ->whereNull('installment_payments.paid_at')
            ->whereDate('installment_payments.due_date', '<=', $next7Str)
            ->orderBy('installment_payments.due_date', 'asc')
            ->take(3)
            ->select(
                'installments.id as installment_id',
                'installments.title',
                'installments.amount',
                'installment_payments.id as payment_id',
                'installment_payments.due_date'
            )
            ->get()
            ->map(function ($row) use ($today) {
                $due = Carbon::parse($row->due_date)->startOfDay();
                $diffDays = (int) $today->diffInDays($due, false);
                $row->amount = round((float) $row->amount, 2);
                $row->days_diff = $diffDays;
                $row->is_overdue = $diffDays < 0;
                return $row;
            });

        // مهام النهاردة (نفس مصدر خطتي حرفياً)
        $todayTasksAll = GoalTask::where('user_id', $user->id)
            ->whereHas('goal', fn ($q) => $q->where('status', 'active'))
            ->whereDate('scheduled_date', '<=', $todayStr)
            ->with('goal:id,title,domain')
            ->orderByRaw("CASE WHEN status = 'completed' THEN 1 ELSE 0 END ASC")
            ->orderBy('scheduled_date', 'asc')
            ->get();

        $todayPendingOrScheduled = $todayTasksAll->filter(function ($t) use ($todayStr) {
            return $t->status !== 'completed' || ($t->completed_at && Carbon::parse($t->completed_at)->toDateString() === $todayStr);
        })->values();

        $completedTodayCount = $todayPendingOrScheduled->where('status', 'completed')->count();
        $totalTodayCount = $todayPendingOrScheduled->count();

        return [
            'salary' => [
                'amount' => $salary,
                'day'    => $salaryDay,
                'is_set' => $salary > 0,
            ],
            'fiscal_period' => [
                'start'          => $fiscalStart->toDateString(),
                'end'            => $fiscalEnd->toDateString(),
                'next_payday'    => $nextPayday->toDateString(),
                'days_total'     => $daysTotal,
                'days_remaining' => $daysRemaining,
            ],
            'expenses' => [
                'fiscal_total'          => $fiscalExpenses,
                'today_total'           => $todayExpenses,
                'comparison_percentage' => $comparisonPercentage,
            ],
            'installments' => [
                'upcoming_total' => $upcomingInstallments,
                'overdue_total'  => $overdueInstallments,
                'due_total'      => $totalDueInstallments,
                'due_soon'       => $dueSoonItems,
            ],
            'goal_reserve' => $goalReserve,
            'budget' => [
                'available_month' => $availableMonth,
                'allowed_today'   => $allowedToday,
                'remaining_today' => $remainingToday,
                'is_negative'     => $remainingToday < 0,
                'percent_spent'   => $salary > 0 ? min(100, (int) round((($fiscalExpenses + $totalDueInstallments + $goalReserve) / $salary) * 100)) : 0,
            ],
            'today_tasks' => [
                'completed' => $completedTodayCount,
                'total'     => $totalTodayCount,
                'items'     => $todayPendingOrScheduled->take(5)->values(),
            ],
            'active_goal' => $activeGoal,
        ];
    }
}
