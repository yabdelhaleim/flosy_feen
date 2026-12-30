<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Goal;
use App\Models\GoalReward;
use App\Models\GoalTask;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class AssistantService
{
    public function __construct(
        protected DashboardService $dashboardService,
        protected GoalService $goalService,
        protected ContentStudioService $studioService,
        protected GrowthCopilotService $copilotService
    ) {
    }

    /**
     * معالجة رسالة المستخدم عبر محرك التفكير متعدد الخطوات بدون أي تضارب مع شاشات التطبيق
     */
    public function chat(User $user, string $message, array $context = []): array
    {
        $raw = trim($message);
        $normalized = $this->normalizeArabic($raw);
        $summary = $this->dashboardService->getUnifiedSummary($user);

        // 1. التحقق من وجود مسودة خطة قيد التعديل في سياق الجلسة
        if (!empty($context['pending_action']) && ($context['pending_action']['type'] ?? '') === 'create_goal') {
            $adjusted = $this->tryAdjustPendingPlan($user, $raw, $normalized, $context['pending_action'], $summary);
            if ($adjusted !== null) {
                return $adjusted;
            }
        }

        // 2. تصنيف النية واستخراج الكيانات
        $intent = $this->classifyIntent($normalized);

        return match ($intent) {
            'greeting'         => $this->handleGreeting($user, $summary),
            'identity'         => $this->handleIdentity($user),
            'thanks'           => $this->handleThanks($user),
            'what_if_spend'    => $this->handleWhatIfSpend($user, $raw, $normalized, $summary),
            'expense_draft'    => $this->handleExpenseDraft($raw, $normalized, $summary),
            'account_due'      => $this->handleAccountDue($summary),
            'daily_budget'     => $this->handleDailyBudget($summary),
            'spending_analysis'=> $this->handleSpendingAnalysis($user, $normalized, $summary),
            'plan_create_draft'=> $this->handlePlanCreateDraft($user, $raw, $normalized, $summary),
            'low_energy'       => $this->handleLowEnergy($user),
            'rebalance_draft'  => $this->handleRebalanceDraft($user, $summary),
            'split_task_draft' => $this->handleSplitTaskDraft($user),
            'plan_status'      => $this->handlePlanStatus($user, $summary),
            'rewards_status'   => $this->handleRewardsStatus($user),
            'studio_research'  => $this->handleStudioResearch($user, $raw, $normalized, $context),
            'study_summarize'  => $this->handleStudySummarize($user, $raw),
            'app_guide'        => $this->handleAppGuide($normalized),
            default            => $this->handleSmartOverview($user, $raw, $summary),
        };
    }

    /**
     * تنفيذ الإجراء بعد أخذ الإذن الصريح من المستخدم
     */
    public function executeAction(User $user, array $action): array
    {
        $type = $action['type'] ?? '';
        $payload = $action['payload'] ?? [];

        return match ($type) {
            'create_goal' => $this->executeCreateGoal($user, $payload),
            'create_expense' => $this->executeCreateExpense($user, $payload),
            'rebalance_goal' => $this->executeRebalanceGoal($user, $payload),
            'split_task' => $this->executeSplitTask($user, $payload),
            'complete_task' => $this->executeCompleteTask($user, $payload),
            'schedule_spaced_repetition' => $this->executeSpacedRepetition($user, $payload),
            default => throw new \InvalidArgumentException('نوع الإجراء غير مدعوم.'),
        };
    }

    private function normalizeArabic(string $text): string
    {
        $western = ['0','1','2','3','4','5','6','7','8','9'];
        $eastern = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
        $text = str_replace($eastern, $western, $text);
        $text = mb_strtolower($text, 'UTF-8');
        $text = str_replace(['أ', 'إ', 'آ'], 'ا', $text);
        $text = str_replace(['ة'], 'ه', $text);
        $text = str_replace(['ى'], 'ي', $text);
        return trim(preg_replace('/\s+/u', ' ', $text));
    }

    private function extractFirstNumber(string $normalized): ?float
    {
        if (preg_match('/(\d+(?:\.\d{1,2})?)/', $normalized, $m)) {
            return (float) $m[1];
        }
        return null;
    }

    private function classifyIntent(string $n): string
    {
        if (preg_match('/^(اهلا|السلام|سلام|صباح|مساء|هاي|هلو|ازيك|عامل ايه|كيف حالك|اخبارك|مرحبا)/u', $n) || str_contains($n, 'كيف حالك') || str_contains($n, 'عامل ايه') || str_contains($n, 'ازيك')) {
            return 'greeting';
        }
        if (str_contains($n, 'اسمك') || str_contains($n, 'مين انت') || str_contains($n, 'انت مين') || str_contains($n, 'تقدر تعمل') || str_contains($n, 'بتعمل ايه')) {
            return 'identity';
        }
        if (preg_match('/^(شكرا|تسلم|عاش|ممتاز|تمام|حبيبي|يعطيك العافيه)/u', $n)) {
            return 'thanks';
        }
        if (preg_match('/https?:\/\/(www\.)?(youtube\.com|youtu\.be)\/\S+/i', $n) || str_contains($n, 'لخص') || str_contains($n, 'تلخيص')) {
            return 'study_summarize';
        }
        if (str_contains($n, 'ترند') || str_contains($n, 'فكره فيديو') || str_contains($n, 'افكار') || str_contains($n, 'يوتيوب') || str_contains($n, 'سوشيال')) {
            if (!str_contains($n, 'خطه') && !str_contains($n, 'اوصل')) {
                return 'studio_research';
            }
        }
        if ((str_contains($n, 'لو ') || str_contains($n, 'اشتريت') || str_contains($n, 'دفعت')) && (str_contains($n, 'هيحصل') || str_contains($n, 'هيبقي') || str_contains($n, 'يتبقي') || str_contains($n, 'اقدر اصرف') || str_contains($n, 'لو اشتريت'))) {
            return 'what_if_spend';
        }
        if ((str_contains($n, 'صرفت') || str_contains($n, 'دفعت') || str_contains($n, 'سجل مصروف')) && $this->extractFirstNumber($n) !== null) {
            return 'expense_draft';
        }
        if (str_contains($n, 'عليا كام') || str_contains($n, 'اقساط') || str_contains($n, 'مستحق') || str_contains($n, 'قسط')) {
            return 'account_due';
        }
        if (str_contains($n, 'فاضلي كام') || str_contains($n, 'اصرف كام') || str_contains($n, 'مسموح') || str_contains($n, 'جه منين') || str_contains($n, 'مرتبي')) {
            return 'daily_budget';
        }
        if (str_contains($n, 'صرف') && (str_contains($n, 'اكل') || str_contains($n, 'مواصلات') || str_contains($n, 'اكتر يوم') || str_contains($n, 'تحليل') || str_contains($n, 'الشهر'))) {
            return 'spending_analysis';
        }
        if (str_contains($n, 'تعبان') || str_contains($n, 'طاقتي') || str_contains($n, 'ماليش نفس') || str_contains($n, 'صغيره')) {
            return 'low_energy';
        }
        if (str_contains($n, 'رتب') || str_contains($n, 'توزيع') || str_contains($n, 'فاتتني') || str_contains($n, 'متاخر')) {
            return 'rebalance_draft';
        }
        if (str_contains($n, 'قسم') || str_contains($n, 'مكسل') || str_contains($n, 'تقيله') || str_contains($n, 'صعبه')) {
            return 'split_task_draft';
        }
        if (str_contains($n, 'نقاط') || str_contains($n, 'مكافا') || str_contains($n, 'xp')) {
            return 'rewards_status';
        }
        if (str_contains($n, 'خطه') || str_contains($n, 'هدف') || str_contains($n, 'اوصل') || str_contains($n, 'اتعلم') || str_contains($n, 'احوش') || str_contains($n, 'ابدا مشروع')) {
            if (str_contains($n, 'وصلت لفين') || str_contains($n, 'مهامي') || str_contains($n, 'مهمتي') || str_contains($n, 'مهام النهارده')) {
                return 'plan_status';
            }
            return 'plan_create_draft';
        }
        if (str_contains($n, 'مهام') || str_contains($n, 'مهمه') || str_contains($n, 'وصلت لفين')) {
            return 'plan_status';
        }
        if (str_contains($n, 'ابدا منين') || str_contains($n, 'ازاي') || str_contains($n, 'شرح') || str_contains($n, 'فين')) {
            return 'app_guide';
        }

        return 'smart_overview';
    }

    private function handleAccountDue(array $summary): array
    {
        $overdue = (float) ($summary['installments']['overdue_total'] ?? 0);
        $upcoming = (float) ($summary['installments']['upcoming_total'] ?? 0);
        $dueSoon = $summary['installments']['due_soon'] ?? [];
        $todayRem = (float) ($summary['budget']['remaining_today'] ?? 0);

        $thinking = [
            '١. فهم النية: استعلام مباشر عن الالتزامات والأقساط المستحقة الآن.',
            '٢. فحص سجل الأقساط من مصدر الحقيقة الموحد (paid_at و due_date).',
            '٣. مقارنة إجمالي المستحق بالرصيد المتاح النهاردة.',
            '٤. ترتيب الأولويات: المتأخر أولاً ثم القادم خلال 7 أيام.',
        ];

        $totalDue = round($overdue + $upcoming, 2);
        if ($totalDue <= 0) {
            $reply = 'معندكش أي أقساط مستحقة أو متأخرة الشهر ده. وضعك في الالتزامات سليم، وفاضل لك النهاردة ' . number_format($todayRem, 0) . ' ج.م.';
        } else {
            $parts = [];
            if ($overdue > 0) $parts[] = 'متأخر عليك ' . number_format($overdue, 0) . ' ج.م';
            if ($upcoming > 0) $parts[] = 'ومستحق الشهر ده ' . number_format($upcoming, 0) . ' ج.م';
            $reply = 'إجمالي التزاماتك دلوقتي ' . number_format($totalDue, 0) . ' ج.م (' . implode(' ', $parts) . ').';
            if (!empty($dueSoon)) {
                $first = $dueSoon[0];
                $reply .= " أقرب قسط: «{$first->title}» بمبلغ " . number_format((float) $first->amount, 0) . " ج.م.";
            }
        }

        return [
            'reply' => $reply,
            'thinking_steps' => $thinking,
            'intent' => 'account_due',
            'link' => ['label' => 'افتح جدول الأقساط', 'href' => '/money?tab=installments'],
            'context' => ['last_intent' => 'account_due'],
        ];
    }

    private function handleDailyBudget(array $summary): array
    {
        if (!($summary['salary']['is_set'] ?? false)) {
            return [
                'reply' => 'لسه ما حددتش مرتبك ويوم القبض، عشان كده مش هقدر أحسب المسموح اليومي بدقة. حدده من صفحة الفلوس أو حسابي.',
                'thinking_steps' => [
                    '١. فهم النية: حساب المسموح اليومي للصرف.',
                    '٢. فحص المرتب: القيمة غير مسجلة حالياً.',
                    '٣. قرار الأولوية: توجيه لتحديد المرتب بدل إظهار رقم وهمي.',
                ],
                'intent' => 'daily_budget',
                'link' => ['label' => 'حدّد المرتب الآن', 'href' => '/money'],
                'context' => ['last_intent' => 'daily_budget'],
            ];
        }

        $allowed = (float) ($summary['budget']['allowed_today'] ?? 0);
        $remToday = (float) ($summary['budget']['remaining_today'] ?? 0);
        $spentToday = (float) ($summary['expenses']['today_total'] ?? 0);
        $daysRem = (int) ($summary['fiscal_period']['days_remaining'] ?? 1);
        $availMonth = (float) ($summary['budget']['available_month'] ?? 0);

        $reply = $remToday < 0
            ? 'إنت زايد النهاردة بمبلغ ' . number_format(abs($remToday), 0) . ' ج.م عن المسموح اليومي (' . number_format($allowed, 0) . ' ج.م). متبقي ' . $daysRem . ' أيام على يوم القبض.'
            : 'فاضل لك النهاردة ' . number_format($remToday, 0) . ' ج.م (من مسموح ' . number_format($allowed, 0) . ' ج.م، وصرفت النهاردة ' . number_format($spentToday, 0) . ' ج.م). الصافي المتاح لآخر الشهر المالي ' . number_format($availMonth, 0) . ' ج.م.';

        return [
            'reply' => $reply,
            'thinking_steps' => [
                '١. فهم النية: حساب الرقم المتاح لليوم ونهاية الشهر المالي.',
                '٢. سحب الحسبة من /api/summary (المرتب - المصاريف - الأقساط - حجز الهدف) ÷ الأيام المتبقية.',
                '٣. خصم مصاريف اليوم (' . number_format($spentToday, 0) . ' ج.م) لإخراج الصافي المتاح.',
            ],
            'intent' => 'daily_budget',
            'link' => ['label' => 'تفاصيل الفلوس', 'href' => '/money'],
            'context' => ['last_intent' => 'daily_budget'],
        ];
    }

    private function handleWhatIfSpend(User $user, string $raw, string $normalized, array $summary): array
    {
        $amount = $this->extractFirstNumber($normalized);
        if ($amount === null || $amount <= 0) {
            return [
                'reply' => 'اكتب المبلغ اللي بتفكر تصرفه (مثلاً: «لو اشتريت حاجة بـ 500 جنيه النهاردة هيحصل إيه؟»).',
                'thinking_steps' => ['١. فهم النية: محاكاة أثر صرف مبلغ على الميزانية.', '٢. لم يُذكر رقم واضح في الرسالة.'],
                'intent' => 'what_if_spend',
                'context' => ['last_intent' => 'what_if_spend'],
            ];
        }

        if ($amount > 999999999.99) {
            return [
                'reply' => 'الحد الأقصى للمبالغ المسموح بها هو 999,999,999.99 ج.م.',
                'thinking_steps' => ['١. فحص الحد الأقصى للمبالغ: الرقم يتجاوز الحد المسموح.'],
                'intent' => 'what_if_spend',
                'context' => ['last_intent' => 'what_if_spend'],
            ];
        }

        if (!($summary['salary']['is_set'] ?? false)) {
            return $this->handleDailyBudget($summary);
        }

        $daysRem = max(1, (int) ($summary['fiscal_period']['days_remaining'] ?? 1));
        $currentRemToday = (float) ($summary['budget']['remaining_today'] ?? 0);
        $currentAvailMonth = (float) ($summary['budget']['available_month'] ?? 0);
        $afterToday = round($currentRemToday - $amount, 2);
        $afterMonth = round($currentAvailMonth - $amount, 2);
        $newDailyForRest = $daysRem > 1 ? round($afterMonth / ($daysRem - 1), 2) : $afterMonth;

        $overdueTotal = (float) ($summary['installments']['overdue_total'] ?? 0);

        $thinking = [
            '١. فهم النية: محاكاة مالية (What-If) لصرف ' . number_format($amount, 2) . ' ج.م الآن.',
            '٢. فحص الصافي المتاح لباقي الشهر (' . number_format($currentAvailMonth, 0) . ' ج.م على ' . $daysRem . ' أيام).',
            '٣. فحص وجود تعارض مع الأقساط المتأخرة (' . number_format($overdueTotal, 0) . ' ج.م).',
            '٤. إعادة احتساب المسموح اليومي للأيام المتبقية بعد الخصم.',
        ];

        if ($overdueTotal > 0) {
            $reply = 'تنبيه أولوية: عندك أقساط متأخرة بـ ' . number_format($overdueTotal, 0) . ' ج.م. لو صرفت ' . number_format($amount, 0) . ' ج.م دلوقتي هيتبقى لباقي الشهر ' . number_format($afterMonth, 0) . ' ج.م (المسموح اليومي الجديد ' . number_format(max(0, $newDailyForRest), 0) . ' ج.م). الأفضل سداد المتأخر الأول.';
        } elseif ($afterMonth < 0) {
            $reply = 'تحذير عجز: المبلغ ده أكبر من الصافي المتاح لآخر الشهر! رصيدك هينزل لـ ' . number_format($afterMonth, 0) . ' ج.م وهتتزنق في باقي الـ ' . $daysRem . ' أيام.';
        } elseif ($afterToday < 0) {
            $reply = 'هتتجاوز مسموح النهاردة بـ ' . number_format(abs($afterToday), 0) . ' ج.م، بس إجمالي الشهر لسه متاح (' . number_format($afterMonth, 0) . ' ج.م). المسموح اليومي هينزل من بكرة لـ ' . number_format(max(0, $newDailyForRest), 0) . ' ج.م عشان توصل يوم القبض بأمان.';
        } else {
            $reply = 'آمن تماماً! بعد صرف ' . number_format($amount, 0) . ' ج.م هيفضل لك النهاردة ' . number_format($afterToday, 0) . ' ج.م، والمسموح اليومي لباقي الأيام هيبقى ' . number_format($newDailyForRest, 0) . ' ج.م.';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => $thinking,
            'intent' => 'what_if_spend',
            'context' => ['last_intent' => 'what_if_spend'],
        ];
    }

    private function handleSpendingAnalysis(User $user, string $normalized, array $summary): array
    {
        $start = $summary['fiscal_period']['start'] ?? Carbon::now()->startOfMonth()->toDateString();
        $today = Carbon::today()->toDateString();

        $expenses = $user->expenses()
            ->whereDate('date', '>=', $start)
            ->whereDate('date', '<=', $today)
            ->get();

        $total = round((float) $expenses->sum('amount'), 2);
        $byCat = $expenses->groupBy('category')->map(fn ($items) => round((float) $items->sum('amount'), 2))->sortDesc();

        $catLabels = [
            'food' => 'الأكل',
            'transport' => 'المواصلات',
            'shopping' => 'التسوق',
            'bills' => 'الفواتير',
            'housing' => 'السكن',
            'health' => 'الصحة',
            'entertainment' => 'الترفيه',
            'other' => 'أخرى',
        ];

        $topCat = $byCat->keys()->first();
        $topAmt = $topCat ? $byCat->get($topCat) : 0;
        $cmpPct = (int) ($summary['expenses']['comparison_percentage'] ?? 0);

        $thinking = [
            '١. فهم النية: تحليل نمط المصروفات في الفترة المالية الحالية.',
            '٢. تجميع المصروفات حسب التصنيف ومقارنتها بالفترة السابقة.',
            '٣. استخراج أعلى بند صرف لتحويله لقرار واضح.',
        ];

        if ($total <= 0) {
            $reply = 'لسه مفيش مصاريف مسجلة في الفترة المالية الحالية. أول ما تسجل مصروف هحللك أعلى بنود الصرف.';
        } else {
            $topName = $catLabels[$topCat] ?? 'متنوع';
            $cmpText = $cmpPct > 0 ? "بزيادة {$cmpPct}% عن الفترة السابقة" : ($cmpPct < 0 ? 'بوفر ' . abs($cmpPct) . '% عن الفترة السابقة' : 'بنفس معدل الفترة السابقة');
            $reply = 'إجمالي مصروفاتك في الفترة الحالية ' . number_format($total, 2) . ' ج.م (' . $cmpText . '). أعلى بند صرف هو «' . $topName . '» بمبلغ ' . number_format($topAmt, 2) . ' ج.م.';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => $thinking,
            'intent' => 'spending_analysis',
            'link' => ['label' => 'مراجعة المصاريف', 'href' => '/money?tab=expenses'],
            'context' => ['last_intent' => 'spending_analysis'],
        ];
    }

    private function handleExpenseDraft(string $raw, string $normalized, array $summary): array
    {
        $amount = $this->extractFirstNumber($normalized);
        if ($amount === null || $amount < 0.01) {
            return [
                'reply' => 'اكتب المبلغ اللي عايز تسجله بشكل واضح (مثلاً: «صرفت 85 جنيه كافيه»).',
                'thinking_steps' => ['١. لم أجد مبلغاً صالحاً في الرسالة.'],
                'intent' => 'expense_draft',
            ];
        }
        if ($amount > 999999999.99) {
            return [
                'reply' => 'الحد الأقصى للمبلغ هو 999,999,999.99 ج.م، عشان كده ما قدرتش أجهز المصروف.',
                'thinking_steps' => ['١. فحص حدود الأمان للمبلغ: تجاوز 999,999,999.99 ج.م.'],
                'intent' => 'expense_draft',
            ];
        }

        $category = 'other';
        $title = 'مصروف يومي';
        if (preg_match('/(اكل|مطعم|كافيه|قهوه|فطار|غدا|عشا|سوبر ماركت)/u', $normalized)) {
            $category = 'food';
            $title = 'أكل ومشروبات';
        } elseif (preg_match('/(اوبر|تاكسي|بنزين|مواصلات|مترو)/u', $normalized)) {
            $category = 'transport';
            $title = 'مواصلات';
        } elseif (preg_match('/(كهربا|غاز|نت|فاتوره|فواتير|شحن)/u', $normalized)) {
            $category = 'bills';
            $title = 'فواتير';
        } elseif (preg_match('/(دوا|صيدليه|دكتور|علاج)/u', $normalized)) {
            $category = 'health';
            $title = 'صحة وعلاج';
        } elseif (preg_match('/(ايجار|سكن)/u', $normalized)) {
            $category = 'housing';
            $title = 'سكن';
        } elseif (preg_match('/(سينما|خروجه|ترفيه)/u', $normalized)) {
            $category = 'entertainment';
            $title = 'ترفيه';
        } elseif (preg_match('/(شوبينج|لبس|طلبات)/u', $normalized)) {
            $category = 'shopping';
            $title = 'تسوق';
        }

        $date = Carbon::today()->toDateString();

        return [
            'reply' => 'جهزتلك المصروف: «' . $title . '» بمبلغ ' . number_format($amount, 2) . ' ج.م بتاريخ النهاردة. تسمحلي أسجله في حسابك؟',
            'thinking_steps' => [
                '١. استخراج المبلغ (' . number_format($amount, 2) . ' ج.م) والتصنيف (' . $category . ').',
                '٢. التحقق من الحد الأقصى (999,999,999.99 ج.م): صالح.',
                '٣. تجهيز طلب الإذن قبل الحفظ في المصروفات.',
            ],
            'intent' => 'expense_draft',
            'permission_action' => [
                'type' => 'create_expense',
                'label' => 'اسمح بتسجيل المصروف',
                'summary' => "{$title} — " . number_format($amount, 2) . ' ج.م',
                'payload' => [
                    'title' => $title,
                    'amount' => $amount,
                    'category' => $category,
                    'date' => $date,
                ],
            ],
            'context' => ['last_intent' => 'expense_draft'],
        ];
    }

    private function handlePlanCreateDraft(User $user, string $raw, string $normalized, array $summary): array
    {
        $domain = 'general';
        if (preg_match('/(برمج|كود|تطبيق|موقع|بايثون|جافا)/u', $normalized)) $domain = 'coding';
        elseif (preg_match('/(يوتيوب|محتوي|قناه|فيديو|مشترك|مشاهدات|تيك توك|ريلز)/u', $normalized)) $domain = 'content';
        elseif (preg_match('/(مذاكر|كورس|امتحان|دراسه|ماده|انجليزي)/u', $normalized)) $domain = 'study';
        elseif (preg_match('/(مشروع|متجر|مبيعات|عملاء|بيزنس|تسويق)/u', $normalized)) $domain = 'business';
        elseif (preg_match('/(احوش|ادخار|استثمار|مبلغ|لابتوب|عربيه|شقه)/u', $normalized)) $domain = 'finance';
        elseif (preg_match('/(جيم|رياضه|تمرين|وزن|صحه)/u', $normalized)) $domain = 'fitness';

        $days = 30;
        if (preg_match('/(\d+)\s*(يوم|ايام)/u', $normalized, $m)) {
            $days = max(3, min(365, (int) $m[1]));
        } elseif (preg_match('/(\d+)\s*(اسبوع|اسابيع)/u', $normalized, $m)) {
            $days = max(7, min(365, (int) $m[1] * 7));
        } elseif (preg_match('/(\d+)\s*(شهر|شهور)/u', $normalized, $m)) {
            $days = max(14, min(365, (int) $m[1] * 30));
        } elseif (str_contains($normalized, 'اسبوعين')) {
            $days = 14;
        } elseif (str_contains($normalized, 'شهرين')) {
            $days = 60;
        } elseif (str_contains($normalized, 'اسبوع')) {
            $days = 7;
        }

        $dailyMinutes = 30;
        if (preg_match('/(\d+)\s*(دقيقه|دقايق)/u', $normalized, $m)) {
            $dailyMinutes = max(15, min(180, (int) $m[1]));
        } elseif (str_contains($normalized, 'نص ساعه')) {
            $dailyMinutes = 30;
        } elseif (str_contains($normalized, 'ساعه')) {
            $dailyMinutes = 60;
        }

        $targetAmount = null;
        if ($domain === 'finance') {
            $num = $this->extractFirstNumber($normalized);
            if ($num !== null && $num >= 100 && $num <= 999999999.99) {
                $targetAmount = $num;
            }
        }

        $totalHours = max(2, (int) round(($days * $dailyMinutes) / 60));
        $startDate = Carbon::today()->toDateString();
        $deadline = Carbon::today()->addDays($days - 1)->toDateString();

        $cleanTitle = preg_replace('/^(عايز|محتاج|اعمل|اعملي|ابني)\s+(اعمل\s+)?(خطه\s+)?(عشان\s+|لـ?\s*)?/u', '', $raw);
        $cleanTitle = mb_substr(trim($cleanTitle ?: $raw), 0, 80, 'UTF-8');

        $existingActive = Goal::where('user_id', $user->id)->where('status', 'active')->first();
        $playbooks = $this->goalService->getPlaybooks();
        $domainLabel = $playbooks[$domain]['name'] ?? 'هدف عام';

        $thinking = [
            "١. تحديد المجال المناسب: {$domainLabel}.",
            "٢. حساب الجدول: {$days} يوم بمعدل {$dailyMinutes} دقيقة/يوم (إجمالي {$totalHours} ساعة).",
            $existingActive
                ? "٣. فحص التعارض: يوجد هدف نشط «{$existingActive->title}» — سيتم تنبيه المستخدم لأرشفته قبل الاعتماد."
                : '٣. فحص التعارض: لا يوجد هدف نشط متعارض.',
        ];

        $warning = null;
        if ($targetAmount !== null && ($summary['salary']['is_set'] ?? false)) {
            $availMonth = (float) ($summary['budget']['available_month'] ?? 0);
            $months = max(1, (int) ceil($days / 30));
            $neededPerMonth = round($targetAmount / $months, 0);
            if ($availMonth > 0 && $neededPerMonth > $availMonth) {
                $warning = "ملاحظة مالية: الادخار المطلوب ({$neededPerMonth} ج.م/شهر) أعلى من المتاح حالياً ({$availMonth} ج.م/شهر) — تقدر تطول المدة لو حابب.";
            }
            $thinking[] = "٤. مطابقة المبلغ المستهدف مع صافي المرتب الشهري.";
        } else {
            $thinking[] = '٤. تجهيز كارت الإذن الصريح قبل إنشاء الهدف والمهام.';
        }

        $reply = "جهزتلك خطة «{$cleanTitle}» ({$domainLabel}): {$days} مهمة يومية لمدة {$dailyMinutes} دقيقة، وتوصل يوم {$deadline}.";
        if ($existingActive) {
            $reply .= " تنبيه: هدفك الحالي «{$existingActive->title}» هيتأرشف مش هيتحذف.";
        }
        if ($warning) {
            $reply .= " {$warning}";
        }
        $reply .= ' تسمحلي أعتمد الخطة وأنزلك المهام؟';

        $action = [
            'type' => 'create_goal',
            'label' => 'اسمح بإنشاء الخطة',
            'summary' => "{$cleanTitle} · {$days} يوم · {$dailyMinutes} دقيقة/يوم",
            'payload' => [
                'title' => $cleanTitle,
                'domain' => $domain,
                'total_hours' => $totalHours,
                'daily_minutes' => $dailyMinutes,
                'start_date' => $startDate,
                'deadline' => $deadline,
                'target_amount' => $targetAmount,
            ],
        ];

        return [
            'reply' => $reply,
            'thinking_steps' => $thinking,
            'intent' => 'plan_create_draft',
            'permission_action' => $action,
            'context' => [
                'last_intent' => 'plan_create_draft',
                'last_domain' => $domain,
                'pending_action' => $action,
            ],
        ];
    }

    private function tryAdjustPendingPlan(User $user, string $raw, string $normalized, array $pendingAction, array $summary): ?array
    {
        if (!preg_match('/(خليها|عدّل|غير|بدل|يوم|ايام|اسبوع|شهر|دقيقه|دقايق)/u', $normalized)) {
            return null;
        }
        $payload = $pendingAction['payload'] ?? [];
        if (empty($payload)) return null;

        $days = Carbon::parse($payload['start_date'])->diffInDays(Carbon::parse($payload['deadline'])) + 1;
        if (preg_match('/(\d+)\s*(يوم|ايام)/u', $normalized, $m)) {
            $days = max(3, min(365, (int) $m[1]));
        } elseif (preg_match('/(\d+)\s*(اسبوع|اسابيع)/u', $normalized, $m)) {
            $days = max(7, min(365, (int) $m[1] * 7));
        } elseif (preg_match('/(\d+)\s*(شهر|شهور)/u', $normalized, $m)) {
            $days = max(14, min(365, (int) $m[1] * 30));
        }

        $dailyMinutes = (int) ($payload['daily_minutes'] ?? 30);
        if (preg_match('/(\d+)\s*(دقيقه|دقايق)/u', $normalized, $m)) {
            $dailyMinutes = max(15, min(180, (int) $m[1]));
        }

        $payload['daily_minutes'] = $dailyMinutes;
        $payload['total_hours'] = max(2, (int) round(($days * $dailyMinutes) / 60));
        $payload['deadline'] = Carbon::today()->addDays($days - 1)->toDateString();

        $updatedAction = [
            'type' => 'create_goal',
            'label' => 'اسمح بإنشاء الخطة المعدّلة',
            'summary' => "{$payload['title']} · {$days} يوم · {$dailyMinutes} دقيقة/يوم",
            'payload' => $payload,
        ];

        return [
            'reply' => "عدّلت المسودة زي ما طلبت: «{$payload['title']}» في {$days} يوم ({$dailyMinutes} دقيقة/يوم)، وتوصل يوم {$payload['deadline']}. تسمحلي أعتمدها؟",
            'thinking_steps' => [
                '١. استرجاع مسودة الخطة من ذاكرة المحادثة.',
                "٢. تعديل المدة إلى {$days} يوم والالتزام اليومي إلى {$dailyMinutes} دقيقة.",
                '٣. تحديث تاريخ الوصول وإعادة عرض كارت الإذن.',
            ],
            'intent' => 'plan_create_draft',
            'permission_action' => $updatedAction,
            'context' => [
                'last_intent' => 'plan_create_draft',
                'last_domain' => $payload['domain'],
                'pending_action' => $updatedAction,
            ],
        ];
    }

    private function handlePlanStatus(User $user, array $summary): array
    {
        $goal = $summary['active_goal'] ?? null;
        if (!$goal) {
            return [
                'reply' => 'لسه معندكش هدف نشط حالياً. قولي عايز توصل لإيه وأنا أجهزلك الخطة في ثواني.',
                'thinking_steps' => ['١. فحص الأهداف النشطة: لا يوجد هدف نشط حالياً.'],
                'intent' => 'plan_status',
                'link' => ['label' => 'افتح خطتي', 'href' => '/plan'],
                'context' => ['last_intent' => 'plan_status'],
            ];
        }

        $done = (int) ($goal->completed_tasks_count ?? 0);
        $total = (int) ($goal->tasks_count ?? 0);
        $pct = (int) ($goal->completion_percentage ?? 0);
        $todayPending = collect($summary['today_tasks']['items'] ?? [])->where('status', '!=', 'completed');

        $reply = "هدفك الحالي «{$goal->title}»: أنجزت {$done} من {$total} مهمة ({$pct}%).";
        if ($todayPending->isNotEmpty()) {
            $first = $todayPending->first();
            $reply .= " عندك النهاردة {$todayPending->count()} مهام، أولها: «{$first->title}» ({$first->duration_minutes} دقيقة).";
        } else {
            $reply .= ' مهام النهاردة كلها خالصة، عاش!';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => [
                '١. سحب بيانات الهدف النشط من مصدر الحقيقة الموحد (/api/summary).',
                "٢. تطابق الإحصائيات: {$done} من {$total} مهمة ({$pct}%).",
                '٣. فحص مهام اليوم المتبقية.',
            ],
            'intent' => 'plan_status',
            'link' => ['label' => 'افتح خطتي', 'href' => '/plan'],
            'context' => ['last_intent' => 'plan_status', 'last_domain' => $goal->domain],
        ];
    }

    private function handleLowEnergy(User $user): array
    {
        $stats = $this->goalService->getDashboardStats($user->id);
        $task = $stats['low_energy_task'] ?? null;

        if (!$task) {
            return [
                'reply' => 'معندكش مهام متبقية دلوقتي — خد راحة ومكملين بكرة.',
                'thinking_steps' => ['١. البحث عن أصغر مهمة معلقة: لا توجد مهام متبقية.'],
                'intent' => 'low_energy',
            ];
        }

        return [
            'reply' => "ولا يهمك، المهم نحافظ على سلسلتك ({$stats['streak']} يوم). دي أصغر خطوة النهاردة: «{$task->title}» ({$task->duration_minutes} دقيقة بس). تحب نخلصها أو تفتحها؟",
            'thinking_steps' => [
                '١. اكتشاف حالة طاقة منخفضة.',
                '٢. اختيار أصغر مهمة من حيث المدة لحماية الستريك.',
            ],
            'intent' => 'low_energy',
            'permission_action' => [
                'type' => 'complete_task',
                'label' => "تمت المهمة (+{$task->xp_earned} XP)",
                'summary' => $task->title,
                'payload' => ['task_id' => $task->id],
            ],
            'context' => ['last_intent' => 'low_energy'],
        ];
    }

    private function handleRebalanceDraft(User $user, array $summary): array
    {
        $goal = $summary['active_goal'] ?? null;
        if (!$goal) {
            return $this->handlePlanStatus($user, $summary);
        }

        $todayStr = Carbon::today()->toDateString();
        $overdueCount = GoalTask::where('goal_id', $goal->id)
            ->where('status', '!=', 'completed')
            ->whereDate('scheduled_date', '<', $todayStr)
            ->count();

        if ($overdueCount === 0) {
            return [
                'reply' => "جدول «{$goal->title}» منتظم ومفيش أي مهام متأخرة من أيام فاتت.",
                'thinking_steps' => ['١. فحص المهام المتأخرة للهدف النشط: 0 مهام متأخرة.'],
                'intent' => 'rebalance_draft',
            ];
        }

        return [
            'reply' => "عندك {$overdueCount} مهام فاتوا في «{$goal->title}». تسمحلي أعيد توزيعهم بهدوء على الأيام الجاية عشان متتضغطش؟",
            'thinking_steps' => [
                "١. اكتشاف {$overdueCount} مهام مجدولة قبل النهاردة.",
                '٢. تجهيز خطة إعادة التوزيع على الأيام المتبقية حتى الموعد النهائي.',
                '٣. طلب الإذن قبل تعديل الجدول.',
            ],
            'intent' => 'rebalance_draft',
            'permission_action' => [
                'type' => 'rebalance_goal',
                'label' => 'اسمح بإعادة التوزيع',
                'summary' => "إعادة جدولة {$overdueCount} مهام فائتة",
                'payload' => ['goal_id' => $goal->id],
            ],
            'context' => ['last_intent' => 'rebalance_draft'],
        ];
    }

    private function handleSplitTaskDraft(User $user): array
    {
        $task = GoalTask::where('user_id', $user->id)
            ->where('status', '!=', 'completed')
            ->orderByDesc('postpone_count')
            ->orderByDesc('duration_minutes')
            ->first();

        if (!$task) {
            return [
                'reply' => 'معندكش مهام معلقة حالياً عشان أقسمها.',
                'thinking_steps' => ['١. فحص المهام المعلقة: لا توجد مهام حالياً.'],
                'intent' => 'split_task_draft',
            ];
        }

        return [
            'reply' => "شايف إن «{$task->title}» ({$task->duration_minutes} دقيقة) تقيلة شوية. تسمحلي أقسمها لـ 3 خطوات صغيرة تبدأ بـ 5 دقايق بس؟",
            'thinking_steps' => [
                '١. اختيار المهمة الأعلى تأجيلاً أو الأثقل مدة.',
                '٢. تجهيز تقسيم المهمة لـ 3 خطوات متدرجة بدون تضخيم الـ XP.',
                '٣. طلب الإذن قبل استبدال المهمة.',
            ],
            'intent' => 'split_task_draft',
            'permission_action' => [
                'type' => 'split_task',
                'label' => 'اسمح بتقسيم المهمة',
                'summary' => $task->title . ' ➔ 3 خطوات',
                'payload' => ['task_id' => $task->id],
            ],
            'context' => ['last_intent' => 'split_task_draft'],
        ];
    }

    private function handleRewardsStatus(User $user): array
    {
        $available = $this->goalService->getAvailableXp($user->id);
        $nextReward = GoalReward::where('user_id', $user->id)
            ->where('is_claimed', false)
            ->orderBy('xp_required')
            ->first();

        $reply = "معاك حالياً {$available} XP متاحة للاستبدال.";
        if ($nextReward) {
            $diff = max(0, $nextReward->xp_required - $available);
            $reply .= $diff === 0
                ? " تقدر تستلم مكافأتك «{$nextReward->title}» دلوقتي من تبويب التقدّم!"
                : " ناقصك {$diff} نقطة عشان تستلم «{$nextReward->title}».";
        }

        return [
            'reply' => $reply,
            'thinking_steps' => ['١. حساب الرصيد المتاح (النقاط المكتسبة - المستبدلة).', '٢. مقارنة الرصيد بأقرب مكافأة غير مستلمة.'],
            'intent' => 'rewards_status',
            'link' => ['label' => 'افتح التقدّم والمكافآت', 'href' => '/plan'],
        ];
    }

    private function handleStudioResearch(User $user, string $raw, string $normalized, array $context): array
    {
        $keyword = trim(preg_replace('/^(ابحث|دور|دورلي|هات|اقترح)\s+(عن|على|لي)?\s*(ترندات|ترند|افكار|فيديوهات)?\s*(عن)?/u', '', $raw));
        $keyword = trim(str_replace(['شورتس', 'ريلز', 'في مصر', 'في السعودية'], '', $keyword));
        if ($keyword === '' && !empty($context['last_topic'])) {
            $keyword = $context['last_topic'];
        }
        if ($keyword === '') {
            return [
                'reply' => 'اكتب اسم المجال اللي عايزني أبحثلك فيه (مثلاً: «دور على ترندات التجارة الإلكترونية»).',
                'thinking_steps' => ['١. فهم النية: بحث ترندات وأفكار محتوى.', '٢. مطلوب تحديد الموضوع.'],
                'intent' => 'studio_research',
            ];
        }

        $region = str_contains($normalized, 'السعوديه') ? 'SA' : (str_contains($normalized, 'الامارات') ? 'AE' : 'EG');
        $format = (str_contains($normalized, 'شورتس') || str_contains($normalized, 'ريلز')) ? 'shorts' : 'all';

        try {
            $res = $this->studioService->research($user, $keyword, $region, $format);
            $ideas = array_slice($res['ideas'] ?? [], 0, 3);
            $topTitle = $ideas[0]['title'] ?? "أفكار حول {$keyword}";
            $topHook = $ideas[0]['hook'] ?? '';
            $sugCount = count($res['suggestions'] ?? []);

            return [
                'reply' => "حللت بحث الجمهور ({$sugCount} مؤشر بحث) والفيديوهات الصاعدة في «{$keyword}». أقوى فكرة مقترحة الآن: «{$topTitle}»" . ($topHook ? " — البداية: {$topHook}" : ''),
                'thinking_steps' => [
                    "١. استخراج الموضوع ({$keyword}) والسوق ({$region}).",
                    '٢. سحب اقتراحات البحث الحية والفيديوهات المتفوقة.',
                    '٣. ترشيح الفكرة الأعلى جاذبية مع إمكانية إضافتها لخطتك.',
                ],
                'intent' => 'studio_research',
                'ideas' => $ideas,
                'link' => ['label' => 'افتح أدوات المحتوى كاملة', 'href' => '/goals/studio?tab=research&domain=content'],
                'context' => ['last_intent' => 'studio_research', 'last_topic' => $keyword],
            ];
        } catch (\Throwable) {
            return [
                'reply' => "جربت أبحث في «{$keyword}» وحصلت مشكلة مؤقتة في الاتصال، تقدر تفتح أدوات المحتوى وتجرب البحث من هناك.",
                'thinking_steps' => ['١. تعذر جلب بيانات البحث الخارجية حالياً.'],
                'intent' => 'studio_research',
                'link' => ['label' => 'افتح أدوات المحتوى', 'href' => '/goals/studio'],
            ];
        }
    }

    private function handleStudySummarize(User $user, string $raw): array
    {
        preg_match('/https?:\/\/\S+/i', $raw, $m);
        $url = $m[0] ?? null;
        $notes = $url ? null : trim(preg_replace('/^(لخص|تلخيص|فيديو)\s*/u', '', $raw));

        if (!$url && mb_strlen((string) $notes) < 10) {
            return [
                'reply' => 'ابعت رابط فيديو اليوتيوب أو الصق ملاحظات الدرس، وهلخصهولك وأجهزلك جدول مراجعة (3 / 7 / 21 يوم).',
                'thinking_steps' => ['١. فهم النية: تلخيص درس وجدولة المراجعة المتباعدة.'],
                'intent' => 'study_summarize',
            ];
        }

        try {
            $res = $this->copilotService->summarizeStudyVideo($user, $url, $notes);
            $title = $res['title'] ?? 'ملخص الدرس';
            $bullets = array_slice($res['key_points'] ?? [], 0, 3);
            $reply = "ملخص «{$title}»:\n• " . implode("\n• ", $bullets);

            return [
                'reply' => $reply,
                'thinking_steps' => [
                    '١. فحص الرابط والتحقق من أمان المصدر.',
                    '٢. استخراج النقاط الرئيسية والفصول من محتوى الدرس.',
                    '٣. تجهيز إذن جدولة المراجعة المتباعدة (3 / 7 / 21 يوم).',
                ],
                'intent' => 'study_summarize',
                'permission_action' => [
                    'type' => 'schedule_spaced_repetition',
                    'label' => 'اسمح بجدولة المراجعة (3/7/21)',
                    'summary' => "مراجعة: {$title}",
                    'payload' => ['title' => $title],
                ],
            ];
        } catch (\Throwable $e) {
            return [
                'reply' => $e->getMessage() ?: 'تعذر تلخيص هذا الرابط، تأكد إنه رابط يوتيوب صحيح.',
                'thinking_steps' => ['١. فشل التحقق من الرابط أو استخراج البيانات.'],
                'intent' => 'study_summarize',
            ];
        }
    }

    private function handleAppGuide(string $normalized): array
    {
        if (str_contains($normalized, 'قسط')) {
            return [
                'reply' => 'عشان تضيف قسط: افتح «الفلوس» ➔ اختار تبويب «أقساط» ➔ اضغط «+ أضف قسط» وحدد القيمة وتاريخ أول استحقاق، وهنخصمه من حساب المتبقي تلقائياً.',
                'thinking_steps' => ['١. توجيه المستخدم لشاشة الأقساط داخل الفلوس.'],
                'intent' => 'app_guide',
                'link' => ['label' => 'روح للأقساط', 'href' => '/money?tab=installments'],
            ];
        }

        return [
            'reply' => 'ابدأ بخطوتين بسيطتين: ١) سجل مرتبك ويوم القبض في «الفلوس» عشان تعرف رقم «فاضل لك النهاردة»، ٢) قولي هنا عايز توصل لإيه وأنا أجهزلك خطتك اليومية بضغطة واحدة.',
            'thinking_steps' => ['١. تبسيط خطوات البداية للمستخدم الجديد في نقطتين عمليتين.'],
            'intent' => 'app_guide',
            'link' => ['label' => 'افتح شاشة الفلوس', 'href' => '/money'],
        ];
    }

    private function handleGreeting(User $user, array $summary): array
    {
        $firstName = explode(' ', trim((string) $user->name))[0] ?: 'صديقي';
        $remToday = number_format((float) ($summary['budget']['remaining_today'] ?? 0), 0);
        $done = (int) ($summary['today_tasks']['completed'] ?? 0);
        $total = (int) ($summary['today_tasks']['total'] ?? 0);

        $reply = "أهلاً بيك يا {$firstName}! أنا تمام وجاهز أساعدك.";
        if ($summary['salary']['is_set'] ?? false) {
            $reply .= " فاضل لك النهاردة {$remToday} ج.م، ومهامك {$done} من {$total}. تحب نبدأ بإيه؟";
        } else {
            $reply .= ' قولي عايز نرتب مصاريفك ولا نعمل خطة هدف جديدة؟';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => ['١. الترحيب بالمستخدم وقراءة ملخص يومه السريع.'],
            'intent' => 'greeting',
        ];
    }

    private function handleIdentity(User $user): array
    {
        $firstName = explode(' ', trim((string) $user->name))[0] ?: 'صديقي';
        return [
            'reply' => "أنا مساعد VANTA الشخصي يا {$firstName}. أقدر أحسبلك فاضل لك كام النهاردة، أتابع أقساطك، أحسبلك تأثير أي شراء قبل ما تدفع، وأعملك خطة كاملة لأي هدف بعد ما آخد إذنك.",
            'thinking_steps' => ['١. التعريف بهوية المساعد وقدراته الأساسية في الماليات والأهداف.'],
            'intent' => 'identity',
        ];
    }

    private function handleThanks(User $user): array
    {
        $firstName = explode(' ', trim((string) $user->name))[0] ?: 'صديقي';
        return [
            'reply' => "العفو يا {$firstName}! تحت أمرك في أي وقت لو حابب تراجع ميزانيتك أو تعدّل خطتك.",
            'thinking_steps' => ['١. الرد على الشكر والحفاظ على سياق المحادثة.'],
            'intent' => 'thanks',
        ];
    }

    private function handleSmartOverview(User $user, string $raw, array $summary): array
    {
        $thinking = [
            '١. تحليل الرسالة ومحاولة ربطها ببيانات الحساب أو الأهداف.',
            '٢. لم تتطابق مع أمر مالي أو هدفي محدد — تقديم توجيه واضح بناءً على الرسالة.',
        ];

        $short = mb_substr(trim($raw), 0, 40, 'UTF-8');
        $reply = "فهمت رسالتك «{$short}»، بس عشان أساعدك صح قولي حاجة محددة زي: «عليا كام النهاردة؟»، «صرفت 85 جنيه كافيه»، أو «عايز أعمل خطة أتعلم برمجة في شهر».";

        return [
            'reply' => $reply,
            'thinking_steps' => $thinking,
            'intent' => 'smart_overview',
        ];
    }

    private function executeCreateGoal(User $user, array $payload): array
    {
        $allowedDomains = array_keys($this->goalService->getPlaybooks());
        $domain = in_array($payload['domain'] ?? 'general', $allowedDomains, true) ? $payload['domain'] : 'general';

        $goal = DB::transaction(function () use ($user, $payload, $domain) {
            // أرشفة أي هدف نشط سابق بدل حذفه للحفاظ على الاتساق مع شاشة خطتي
            Goal::where('user_id', $user->id)->where('status', 'active')->update(['status' => 'archived']);

            $goal = Goal::create([
                'user_id' => $user->id,
                'title' => mb_substr((string) ($payload['title'] ?? 'هدفي الجديد'), 0, 255, 'UTF-8'),
                'domain' => $domain,
                'total_hours' => max(1, min(5000, (float) ($payload['total_hours'] ?? 15))),
                'daily_minutes' => max(5, min(720, (int) ($payload['daily_minutes'] ?? 30))),
                'start_date' => $payload['start_date'] ?? Carbon::today()->toDateString(),
                'deadline' => $payload['deadline'] ?? Carbon::today()->addDays(29)->toDateString(),
                'target_amount' => isset($payload['target_amount']) && $payload['target_amount'] > 0
                    ? min(999999999.99, (float) $payload['target_amount'])
                    : null,
                'status' => 'active',
            ]);

            $this->goalService->generateTasksForGoal($goal);
            return $goal->loadCount(['tasks', 'tasks as completed_tasks_count' => fn ($q) => $q->where('status', 'completed')]);
        });

        return [
            'message' => "تم إنشاء خطة «{$goal->title}» ({$goal->tasks_count} مهمة يومية) وهي جاهزة الآن في خطتي.",
            'redirect_href' => '/plan',
            'redirect_label' => 'افتح خطتي ونفّذ أول مهمة',
            'data' => $goal,
        ];
    }

    private function executeCreateExpense(User $user, array $payload): array
    {
        $amount = round((float) ($payload['amount'] ?? 0), 2);
        if ($amount < 0.01 || $amount > 999999999.99) {
            throw new \InvalidArgumentException('المبلغ لازم يكون بين 0.01 و 999,999,999.99 ج.م.');
        }

        $expense = Expense::create([
            'user_id' => $user->id,
            'title' => mb_substr((string) ($payload['title'] ?? 'مصروف'), 0, 255, 'UTF-8'),
            'amount' => $amount,
            'category' => $payload['category'] ?? 'other',
            'date' => $payload['date'] ?? Carbon::today()->toDateString(),
        ]);

        return [
            'message' => 'تم تسجيل المصروف (' . number_format($amount, 2) . ' ج.م) وتحديث رقم النهاردة.',
            'redirect_href' => '/money?tab=expenses',
            'redirect_label' => 'اعرض المصروف في الفلوس',
            'data' => $expense,
        ];
    }

    private function executeRebalanceGoal(User $user, array $payload): array
    {
        $goal = Goal::where('user_id', $user->id)->findOrFail((int) ($payload['goal_id'] ?? 0));
        $moved = $this->goalService->rebalanceGoal($goal);

        return [
            'message' => $moved > 0 ? "تم إعادة توزيع {$moved} مهام فائتة على الأيام القادمة." : 'جدولك منتظم بالفعل.',
            'redirect_href' => '/plan',
            'redirect_label' => 'افتح خطتي',
        ];
    }

    private function executeSplitTask(User $user, array $payload): array
    {
        $task = GoalTask::where('user_id', $user->id)->findOrFail((int) ($payload['task_id'] ?? 0));
        if ($task->status === 'completed') {
            throw new \InvalidArgumentException('هذه المهمة مكتملة بالفعل.');
        }
        $sub = $this->goalService->splitTask($task);

        return [
            'message' => 'تم تقسيم المهمة لـ 3 خطوات صغيرة تبدأ بـ 5 دقايق.',
            'redirect_href' => '/plan',
            'redirect_label' => 'نفّذ أول خطوة في خطتي',
            'data' => $sub,
        ];
    }

    private function executeCompleteTask(User $user, array $payload): array
    {
        return DB::transaction(function () use ($user, $payload) {
            $task = GoalTask::where('user_id', $user->id)->lockForUpdate()->findOrFail((int) ($payload['task_id'] ?? 0));
            if ($task->status === 'completed') {
                throw new \InvalidArgumentException('تم إنجاز هذه المهمة بالفعل.');
            }
            $task->update(['status' => 'completed', 'completed_at' => Carbon::now()]);

            $goal = $task->goal;
            if ($goal && $goal->tasks()->where('status', '!=', 'completed')->count() === 0) {
                $goal->update(['status' => 'completed']);
            }

            return [
                'message' => "عاش! خلصت المهمة وكسبت +{$task->xp_earned} XP.",
                'redirect_href' => '/plan',
                'redirect_label' => 'اعرض التقدّم في خطتي',
            ];
        });
    }

    private function executeSpacedRepetition(User $user, array $payload): array
    {
        $title = mb_substr((string) ($payload['title'] ?? 'مراجعة درس'), 0, 200, 'UTF-8');
        $goal = $this->copilotService->scheduleSpacedRepetition($user, $title);

        return [
            'message' => "تمت جدولة مراجعة «{$title}» على أيام 3 و 7 و 21 في خطتي.",
            'redirect_href' => '/plan',
            'redirect_label' => 'افتح جدول المراجعة في خطتي',
            'data' => $goal,
        ];
    }
}
