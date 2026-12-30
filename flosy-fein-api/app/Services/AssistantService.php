<?php

namespace App\Services;

use App\Models\AssistantLearnedPhrase;
use App\Models\AssistantMessage;
use App\Models\AssistantUserAlias;
use App\Models\Expense;
use App\Models\Goal;
use App\Models\GoalReward;
use App\Models\GoalTask;
use App\Models\GrowthCampaign;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class AssistantService
{
    private const CATEGORY_LABELS = [
        'food' => 'أكل',
        'transport' => 'مواصلات',
        'shopping' => 'تسوق',
        'bills' => 'فواتير',
        'housing' => 'سكن',
        'health' => 'صحة',
        'entertainment' => 'ترفيه',
        'other' => 'أخرى',
    ];

    public function __construct(
        protected DashboardService $dashboardService,
        protected GoalService $goalService,
        protected ContentStudioService $studioService,
        protected GrowthCopilotService $copilotService,
        protected AssistantNlpEngine $nlp
    ) {
    }

    /**
     * استرجاع سجل المحادثة المحفوظ من قاعدة البيانات
     */
    public function getHistory(User $user, int $limit = 40): array
    {
        $messages = AssistantMessage::where('user_id', $user->id)
            ->orderByDesc('id')
            ->take($limit)
            ->get()
            ->reverse()
            ->values()
            ->map(function ($m) {
                $meta = $m->meta ?? [];
                return [
                    'id' => (string) $m->id,
                    'role' => $m->role,
                    'text' => $m->message,
                    'intent' => $m->intent,
                    'confidence' => $meta['confidence'] ?? null,
                    'thinking' => $m->thinking_steps ?? [],
                    'permissionAction' => $meta['permission_action'] ?? null,
                    'actionStatus' => $meta['action_status'] ?? (!empty($meta['permission_action']) ? 'pending' : null),
                    'executedRedirect' => $meta['executed_redirect'] ?? null,
                    'clarifyOptions' => $meta['clarify_options'] ?? null,
                    'aliasPrompt' => $meta['alias_prompt'] ?? null,
                    'candidates' => $meta['candidates'] ?? null,
                    'originalPhrase' => $meta['original_phrase'] ?? null,
                    'link' => $meta['link'] ?? null,
                    'replyTo' => $meta['reply_to'] ?? null,
                    'context' => $meta['context'] ?? null,
                ];
            });

        return $messages->toArray();
    }

    /**
     * معالجة رسالة المستخدم عبر محرك الفهم والتعلم + حفظ السجل
     */
    public function chat(User $user, string $message, array $context = [], ?string $forcedIntent = null, ?int $replyToMessageId = null): array
    {
        $raw = trim($message);
        $summary = $this->dashboardService->getUnifiedSummary($user);

        // استرجاع آخر حالة محادثة من قاعدة البيانات لو الواجهة بعتت context فاضي (مثلاً بعد رفرش)
        if (empty($context) && !$forcedIntent) {
            $lastBot = AssistantMessage::where('user_id', $user->id)
                ->where('role', 'assistant')
                ->orderByDesc('id')
                ->first();
            if ($lastBot && !empty($lastBot->meta['context']) && is_array($lastBot->meta['context'])) {
                $context = $lastBot->meta['context'];
            }
        }

        // جلب الرسالة المشار إليها بالـ Reply إن وُجدت (مقيّدة بمالك الحساب للأمان)
        $replyTarget = null;
        $replyToSnapshot = null;
        if ($replyToMessageId) {
            $targetMsg = AssistantMessage::where('user_id', $user->id)
                ->where('id', $replyToMessageId)
                ->first();
            if ($targetMsg) {
                $cleanExcerpt = preg_replace('/\s+/u', ' ', trim((string) $targetMsg->message)) ?: '';
                if (mb_strlen($cleanExcerpt, 'UTF-8') > 110) {
                    $cleanExcerpt = mb_substr($cleanExcerpt, 0, 107, 'UTF-8') . '...';
                }
                $replyToSnapshot = [
                    'id' => (string) $targetMsg->id,
                    'role' => $targetMsg->role,
                    'excerpt' => $cleanExcerpt,
                ];
                $replyTarget = [
                    'id' => (string) $targetMsg->id,
                    'role' => $targetMsg->role,
                    'intent' => $targetMsg->intent,
                    'text' => (string) $targetMsg->message,
                    'meta' => $targetMsg->meta ?? [],
                    'excerpt' => $cleanExcerpt,
                ];
            }
        }

        $userMessageId = null;
        if (!$forcedIntent) {
            $savedUserMsg = AssistantMessage::create([
                'user_id' => $user->id,
                'role' => 'user',
                'message' => $raw,
                'meta' => $replyToSnapshot ? ['reply_to' => $replyToSnapshot] : null,
            ]);
            $userMessageId = (string) $savedUserMsg->id;
        }

        // دعم الجمل المركبة (Multi-Intent Splitter) مثل: "سجل 80 جنيه اوبر وقولي فاضلي كام"
        if (!$forcedIntent && $replyTarget === null) {
            $clauses = $this->nlp->splitCompoundQuery($raw);
            if (count($clauses) > 1) {
                $parts = [];
                $steps = ['تفكيك الرسالة المركبة إلى ' . count($clauses) . ' طلبات مستقلة ومعالجتها بالترتيب.'];
                $firstAction = null;
                $firstLink = null;
                $lastCtx = $context;

                foreach ($clauses as $clause) {
                    $subRes = $this->processSingleClause($user, $clause, $lastCtx, null, $summary, null);
                    if (!empty($subRes['reply'])) {
                        $parts[] = $subRes['reply'];
                    }
                    if (!empty($subRes['thinking_steps'])) {
                        $steps = array_merge($steps, array_slice($subRes['thinking_steps'], 0, 2));
                    }
                    if ($firstAction === null && !empty($subRes['permission_action'])) {
                        $firstAction = $subRes['permission_action'];
                    }
                    if ($firstLink === null && !empty($subRes['link'])) {
                        $firstLink = $subRes['link'];
                    }
                    if (!empty($subRes['context'])) {
                        $lastCtx = $subRes['context'];
                    }
                }

                $combined = [
                    'reply' => implode("\n\n", $parts),
                    'thinking_steps' => $steps,
                    'intent' => 'multi_intent',
                    'permission_action' => $firstAction,
                    'link' => $firstLink,
                    'confidence' => 90,
                    'original_phrase' => $raw,
                    'context' => $lastCtx,
                ];
                $this->persistBotReply($user, $raw, $combined);
                if ($userMessageId) {
                    $combined['user_message_id'] = $userMessageId;
                }
                return $combined;
            }
        }

        $response = $this->processSingleClause($user, $raw, $context, $forcedIntent, $summary, $replyTarget);
        $this->persistBotReply($user, $raw, $response);
        if ($userMessageId) {
            $response['user_message_id'] = $userMessageId;
        }
        return $response;
    }

    private function processSingleClause(User $user, string $raw, array $context, ?string $forcedIntent, array $summary, ?array $replyTarget = null): array
    {
        $normalized = $this->nlp->normalizeWordNumbers($this->nlp->normalizeArabic($raw));

        // 0. حلقة الرد الصريح على رسالة محددة (Swipe/Quote Reply Target Resolution)
        if (!$forcedIntent && $replyTarget !== null) {
            $replyHandled = $this->tryHandleExplicitReplyTarget($user, $raw, $normalized, $replyTarget, $context);
            if ($replyHandled !== null) {
                return $replyHandled;
            }
        }

        // 1. التحقق من تعديل مسودة خطة قائمة في الجلسة
        if (!$forcedIntent && !empty($context['pending_action']) && ($context['pending_action']['type'] ?? '') === 'create_goal') {
            $adjusted = $this->tryAdjustPendingPlan($user, $raw, $normalized, $context['pending_action'], $summary);
            if ($adjusted !== null) {
                return $adjusted;
            }
        }

        // 1b. ألجواريزم تتبع حالة الحوار والعروض المفتوحة (Dialogue State & Pending Offer Resolver)
        if (!$forcedIntent && !empty($context['pending_offer'])) {
            $offerResolved = $this->tryResolvePendingOffer($user, $raw, $normalized, $context['pending_offer'], $context);
            if ($offerResolved !== null) {
                return $offerResolved;
            }
        }

        // 2. تشغيل المصنّف الموزون + الذاكرة المكتسبة
        if ($forcedIntent) {
            $nlpResult = [
                'intent' => $forcedIntent,
                'confidence' => 100,
                'is_follow_up' => false,
                'normalized' => $normalized,
                'tokens' => $this->nlp->extractTokens($normalized),
                'candidates' => [
                    ['intent' => $forcedIntent, 'label' => AssistantNlpEngine::INTENT_META[$forcedIntent]['label'] ?? $forcedIntent, 'confidence' => 100],
                ],
                'signals' => ['تعلّم مباشر من اختيارك'],
            ];
        } else {
            $nlpResult = $this->nlp->classify($user->id, $raw, $context);
        }

        $intent = $nlpResult['intent'];

        $response = match ($intent) {
            'greeting'              => $this->handleGreeting($user, $summary),
            'identity'              => $this->handleIdentity($user),
            'thanks'                => $this->handleThanks($user),
            'idea_critique'         => $this->handleIdeaCritique($user, $raw, $normalized, $context, $replyTarget),
            'strategic_brand_niche' => $this->handleStrategicBrandNiche($user, $raw, $normalized, $summary),
            'mutation_ref'          => $this->handleMutationRef($user, $normalized),
            'burn_rate'             => $this->handleBurnRate($summary),
            'recurring_check'       => $this->handleRecurringCheck($user),
            'root_cause_budget'     => $this->handleRootCauseBudget($user, $summary),
            'what_if_spend'         => $this->handleWhatIfSpend($user, $raw, $normalized, $summary),
            'expense_draft'         => $this->handleExpenseDraft($user, $raw, $normalized),
            'account_due'           => $this->handleAccountDue($summary),
            'daily_budget'          => $this->handleDailyBudget($summary),
            'spending_analysis'     => $this->handleSpendingAnalysis($user, $normalized, $summary, $context),
            'plan_create_draft'     => $this->handlePlanCreateDraft($user, $raw, $normalized, $summary),
            'low_energy'            => $this->handleLowEnergy($user),
            'rebalance_draft'       => $this->handleRebalanceDraft($user, $summary),
            'split_task_draft'      => $this->handleSplitTaskDraft($user),
            'plan_status'           => $this->handlePlanStatus($user, $summary),
            'rewards_status'        => $this->handleRewardsStatus($user),
            'studio_research'       => $this->handleStudioResearch($user, $raw, $normalized, $context),
            'study_summarize'       => $this->handleStudySummarize($user, $raw),
            'app_guide'             => $this->handleAppGuide($normalized),
            'ambiguous'             => $this->handleAmbiguousOrUnknown($raw, $nlpResult, true),
            default                 => $this->handleAmbiguousOrUnknown($raw, $nlpResult, false),
        };

        $response['confidence'] = $nlpResult['confidence'];
        $response['original_phrase'] = $raw;
        $response['candidates'] = $nlpResult['candidates'] ?? [];

        if (!empty($nlpResult['signals']) && isset($response['thinking_steps'])) {
            $signalLine = 'إشارات الفهم (' . $nlpResult['confidence'] . '%): ' . implode('، ', array_slice($nlpResult['signals'], 0, 3));
            array_unshift($response['thinking_steps'], $signalLine);
        }

        return $response;
    }

    /**
     * حلقة التعلّم النشط والسلبي: يحفظ العبارة أو الاسم الشخصي ثم يرد فوراً بالنية الصحيحة
     */
    public function learn(User $user, array $data): array
    {
        $phrase = trim((string) ($data['phrase'] ?? ''));
        $normalized = $this->nlp->normalizeArabic($phrase);
        $tokens = $this->nlp->extractTokens($normalized);

        // 1. تعليم اسم شخصي / مكان لتصنيف مصروف ("عم سعيد -> food")
        if (!empty($data['alias']) && !empty($data['category'])) {
            $aliasNorm = $this->nlp->normalizeArabic($data['alias']);
            $alias = AssistantUserAlias::updateOrCreate(
                ['user_id' => $user->id, 'alias_normalized' => $aliasNorm],
                ['category' => $data['category']]
            );
            $alias->increment('hits_count');

            // إعادة تشغيل طلب المصروف بعد تعلم التصنيف الجديد
            if ($phrase !== '') {
                $reply = $this->chat($user, $phrase, [], 'expense_draft');
                $reply['learned_note'] = "حفظت في قاموسك أن «{$data['alias']}» تبع تصنيف " . (self::CATEGORY_LABELS[$data['category']] ?? $data['category']) . '.';
                return $reply;
            }

            return ['reply' => "حفظت إن «{$data['alias']}» تبع " . (self::CATEGORY_LABELS[$data['category']] ?? $data['category']) . '.'];
        }

        // 2. التعلّم السلبي عند الضغط على "مش ده قصدي"
        if (!empty($data['wrong_intent']) && $normalized !== '') {
            AssistantLearnedPhrase::where('user_id', $user->id)
                ->where('phrase_normalized', $normalized)
                ->where('intent', $data['wrong_intent'])
                ->decrement('weight', 3);
        }

        // 3. حفظ العبارة بالنية الصحيحة ورفع وزنها
        $targetIntent = $data['intent'] ?? null;
        if ($targetIntent && $normalized !== '') {
            $existing = AssistantLearnedPhrase::where('user_id', $user->id)
                ->where('phrase_normalized', $normalized)
                ->where('intent', $targetIntent)
                ->first();

            if ($existing) {
                $existing->weight = max(12, $existing->weight + 4);
                $existing->hits_count += 1;
                $existing->tokens_json = $tokens;
                $existing->save();
            } else {
                AssistantLearnedPhrase::create([
                    'user_id' => $user->id,
                    'phrase_normalized' => $normalized,
                    'tokens_json' => $tokens,
                    'intent' => $targetIntent,
                    'weight' => 14,
                    'hits_count' => 1,
                ]);
            }

            $reply = $this->chat($user, $phrase, [], $targetIntent);
            $reply['learned_note'] = 'تم التعلّم! هفهم الصياغة دي فوراً في المرات الجاية.';
            return $reply;
        }

        return ['reply' => 'اختر المعنى الأقرب من الأزرار عشان أتعلمه للجاي.'];
    }

    public function executeAction(User $user, array $action): array
    {
        $type = $action['type'] ?? '';
        $payload = $action['payload'] ?? [];

        return match ($type) {
            'create_goal' => $this->executeCreateGoal($user, $payload),
            'create_expense' => $this->executeCreateExpense($user, $payload),
            'update_expense' => $this->executeUpdateExpense($user, $payload),
            'delete_expense' => $this->executeDeleteExpense($user, $payload),
            'rebalance_goal' => $this->executeRebalanceGoal($user, $payload),
            'split_task' => $this->executeSplitTask($user, $payload),
            'complete_task' => $this->executeCompleteTask($user, $payload),
            'schedule_spaced_repetition' => $this->executeSpacedRepetition($user, $payload),
            default => throw new \InvalidArgumentException('نوع الإجراء غير مدعوم.'),
        };
    }

    private function persistBotReply(User $user, string $originalPhrase, array &$response): void
    {
        $saved = AssistantMessage::create([
            'user_id' => $user->id,
            'role' => 'assistant',
            'message' => $response['reply'] ?? '',
            'intent' => $response['intent'] ?? null,
            'thinking_steps' => $response['thinking_steps'] ?? [],
            'meta' => [
                'confidence' => $response['confidence'] ?? null,
                'permission_action' => $response['permission_action'] ?? null,
                'clarify_options' => $response['clarify_options'] ?? null,
                'alias_prompt' => $response['alias_prompt'] ?? null,
                'candidates' => $response['candidates'] ?? null,
                'original_phrase' => $originalPhrase,
                'link' => $response['link'] ?? null,
                'context' => $response['context'] ?? null,
            ],
        ]);
        $response['message_id'] = (string) $saved->id;
    }

    private function extractFirstNumber(string $normalized): ?float
    {
        if (preg_match('/(\d+(?:\.\d{1,2})?)/', $normalized, $m)) {
            return (float) $m[1];
        }
        return null;
    }

    private function handleGreeting(User $user, array $summary): array
    {
        $firstName = explode(' ', trim((string) $user->name))[0] ?: 'صديقي';
        $remToday = number_format((float) ($summary['budget']['remaining_today'] ?? 0), 0);
        $done = (int) ($summary['today_tasks']['completed'] ?? 0);
        $total = (int) ($summary['today_tasks']['total'] ?? 0);

        $reply = "أهلاً بيك يا {$firstName}! أنا جاهز أساعدك.";
        if ($summary['salary']['is_set'] ?? false) {
            $reply .= " فاضل لك النهاردة {$remToday} ج.م، ومهامك {$done} من {$total}. تحب نبدأ بإيه؟";
        } else {
            $reply .= ' قولي عايز نرتب مصاريفك ولا نعمل خطة هدف جديدة؟';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => ['الترحيب بالمستخدم وسحب ملخص الحالة اليومية من مصدر الحقيقة الموحد.'],
            'intent' => 'greeting',
        ];
    }

    private function handleIdentity(User $user): array
    {
        $firstName = explode(' ', trim((string) $user->name))[0] ?: 'صديقي';
        return [
            'reply' => "أنا مساعد VANTA الشخصي يا {$firstName}. أقدر أحسبلك فاضل لك كام النهاردة، أشرحلك فلوسك راحت فين، أحسب تأثير أي شراء قبل ما تدفع، وأبني خطة كاملة لأي هدف بعد إذنك — وكمان بتعلم أسلوب كلامك وأماكن صرفك مع الوقت.",
            'thinking_steps' => ['التعريف بقدرات المساعد الذكي في الحساب المالي وبناء الخطط والتعلّم المستمر.'],
            'intent' => 'identity',
        ];
    }

    private function handleThanks(User $user): array
    {
        $firstName = explode(' ', trim((string) $user->name))[0] ?: 'صديقي';
        return [
            'reply' => "العفو يا {$firstName}! تحت أمرك في أي وقت.",
            'thinking_steps' => ['الرد على الشكر مع بقاء السياق جاهزاً.'],
            'intent' => 'thanks',
        ];
    }

    /**
     * خوارزمية تحليل الأسباب (Root-Cause Variance Engine): "ليه فاضلي قليل؟ / فلوسي راحت فين؟"
     */
    private function handleRootCauseBudget(User $user, array $summary): array
    {
        if (!($summary['salary']['is_set'] ?? false)) {
            return $this->handleDailyBudget($summary);
        }

        $start = Carbon::parse($summary['fiscal_period']['start']);
        $today = Carbon::today();
        $prevStart = $start->copy()->subMonthNoOverflow();
        $prevEnd = $start->copy()->subDay();

        $curExpenses = $user->expenses()
            ->whereDate('date', '>=', $start->toDateString())
            ->whereDate('date', '<=', $today->toDateString())
            ->get();
        $prevExpenses = $user->expenses()
            ->whereDate('date', '>=', $prevStart->toDateString())
            ->whereDate('date', '<=', $prevEnd->toDateString())
            ->get();

        $curByCat = $curExpenses->groupBy('category')->map(fn ($c) => round((float) $c->sum('amount'), 2));
        $prevByCat = $prevExpenses->groupBy('category')->map(fn ($c) => round((float) $c->sum('amount'), 2));

        $reasons = [];
        foreach ($curByCat as $cat => $amt) {
            $prevAmt = (float) $prevByCat->get($cat, 0);
            $delta = round($amt - $prevAmt, 0);
            $catName = self::CATEGORY_LABELS[$cat] ?? $cat;

            if ($prevAmt > 0 && $delta > 100) {
                $pct = (int) round(($delta / $prevAmt) * 100);
                $reasons[] = ['score' => $delta, 'text' => "بند «{$catName}» زاد {$pct}% عن الشهر اللي فات (+" . number_format($delta, 0) . " ج.م)"];
            } elseif ($amt > 0) {
                $reasons[] = ['score' => $amt * 0.6, 'text' => "صرفت في «{$catName}» " . number_format($amt, 0) . " ج.م الشهر ده"];
            }
        }

        $dueInst = (float) ($summary['installments']['due_total'] ?? 0);
        if ($dueInst > 0) {
            $reasons[] = ['score' => $dueInst, 'text' => 'محجوز أقساط مستحقة/متأخرة بمبلغ ' . number_format($dueInst, 0) . ' ج.م'];
        }

        $goalReserve = (float) ($summary['goal_reserve'] ?? 0);
        if ($goalReserve > 0) {
            $reasons[] = ['score' => $goalReserve * 0.8, 'text' => 'محجوز للهدف المالي النشط ' . number_format($goalReserve, 0) . ' ج.م'];
        }

        usort($reasons, fn ($a, $b) => $b['score'] <=> $a['score']);
        $topReasons = array_slice(array_column($reasons, 'text'), 0, 3);

        $remToday = (float) ($summary['budget']['remaining_today'] ?? 0);
        $reply = empty($topReasons)
            ? 'المصاريف والأقساط قليلة جداً لحد دلوقتي، وفاضل لك النهاردة ' . number_format($remToday, 0) . ' ج.م.'
            : "السبب الرئيسي في وضع ميزانيتك الآن:\n• " . implode("\n• ", $topReasons) . "\nوبناءً عليه فاضل لك النهاردة " . number_format($remToday, 0) . ' ج.م.';

        return [
            'reply' => $reply,
            'thinking_steps' => [
                'مقارنة كل تصنيف في الفترة المالية الحالية بالفترة السابقة.',
                'دمج تأثير الأقساط المستحقة وحجز الهدف المالي.',
                'ترتيب الأسباب تنازلياً حسب التأثير الفعلي بالجنيه.',
            ],
            'intent' => 'root_cause_budget',
            'link' => ['label' => 'مراجعة الفلوس', 'href' => '/money'],
            'context' => ['last_intent' => 'root_cause_budget'],
        ];
    }

    private function handleAccountDue(array $summary): array
    {
        $overdue = (float) ($summary['installments']['overdue_total'] ?? 0);
        $upcoming = (float) ($summary['installments']['upcoming_total'] ?? 0);
        $dueSoon = $summary['installments']['due_soon'] ?? [];
        $todayRem = (float) ($summary['budget']['remaining_today'] ?? 0);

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
            'thinking_steps' => [
                'فحص سجل الأقساط المشتق من paid_at و due_date.',
                'مقارنة إجمالي المتأخر والقادم بالمتاح اليوم.',
            ],
            'intent' => 'account_due',
            'link' => ['label' => 'افتح جدول الأقساط', 'href' => '/money?tab=installments'],
            'context' => ['last_intent' => 'account_due'],
        ];
    }

    private function handleDailyBudget(array $summary): array
    {
        if (!($summary['salary']['is_set'] ?? false)) {
            return [
                'reply' => 'لسه ما حددتش مرتبك ويوم القبض، حدده في «الفلوس» عشان أحسبلك المسموح اليومي بدقة.',
                'thinking_steps' => ['فحص المرتب: غير مسجل حتى الآن.'],
                'intent' => 'daily_budget',
                'link' => ['label' => 'حدّد المرتب الآن', 'href' => '/money'],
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
                'حساب المسموح من /api/summary = (المرتب - المصاريف - الأقساط - حجز الهدف) ÷ الأيام المتبقية.',
                'خصم مصاريف النهاردة (' . number_format($spentToday, 0) . ' ج.م).',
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
                'thinking_steps' => ['مطلوب تحديد مبلغ مالي لحساب المحاكاة.'],
                'intent' => 'what_if_spend',
            ];
        }
        if ($amount > 999999999.99) {
            return [
                'reply' => 'الحد الأقصى للمبالغ المسموح بها هو 999,999,999.99 ج.م.',
                'thinking_steps' => ['تجاوز الحد الأقصى المسموح للمبلغ.'],
                'intent' => 'what_if_spend',
            ];
        }
        if (!($summary['salary']['is_set'] ?? false)) {
            return $this->handleDailyBudget($summary);
        }

        $daysRem = max(1, (int) ($summary['fiscal_period']['days_remaining'] ?? 1));
        $afterToday = round((float) ($summary['budget']['remaining_today'] ?? 0) - $amount, 2);
        $afterMonth = round((float) ($summary['budget']['available_month'] ?? 0) - $amount, 2);
        $newDailyForRest = $daysRem > 1 ? round($afterMonth / ($daysRem - 1), 2) : $afterMonth;
        $overdueTotal = (float) ($summary['installments']['overdue_total'] ?? 0);

        if ($overdueTotal > 0) {
            $reply = 'تنبيه أولوية: عندك أقساط متأخرة بـ ' . number_format($overdueTotal, 0) . ' ج.م. لو صرفت ' . number_format($amount, 0) . ' ج.م دلوقتي هيتبقى لباقي الشهر ' . number_format($afterMonth, 0) . ' ج.م (يومي جديد ' . number_format(max(0, $newDailyForRest), 0) . ' ج.م). الأفضل تسدد المتأخر الأول.';
        } elseif ($afterMonth < 0) {
            $reply = 'تحذير عجز: المبلغ ده أكبر من الصافي المتاح لآخر الشهر! رصيدك هينزل لـ ' . number_format($afterMonth, 0) . ' ج.م.';
        } elseif ($afterToday < 0) {
            $reply = 'هتتجاوز مسموح النهاردة بـ ' . number_format(abs($afterToday), 0) . ' ج.م، بس الشهر لسه مكفي (' . number_format($afterMonth, 0) . ' ج.م). المسموح من بكرة هيبقى ' . number_format(max(0, $newDailyForRest), 0) . ' ج.م/يوم.';
        } else {
            $reply = 'آمن تماماً! بعد صرف ' . number_format($amount, 0) . ' ج.م هيفضل لك النهاردة ' . number_format($afterToday, 0) . ' ج.م، والمسموح اليومي لباقي الأيام ' . number_format($newDailyForRest, 0) . ' ج.م.';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => [
                'خصم ' . number_format($amount, 0) . ' ج.م من الصافي المتبقي ومراجعة التعارض مع الأقساط المتأخرة.',
                'إعادة تقسيم المتاح على الـ ' . $daysRem . ' أيام الباقية.',
            ],
            'intent' => 'what_if_spend',
            'context' => ['last_intent' => 'what_if_spend', 'last_amount' => $amount],
        ];
    }

    private function handleSpendingAnalysis(User $user, string $normalized, array $summary, array $context): array
    {
        $dateRange = $this->nlp->extractDateRange($normalized);
        $start = $dateRange['start'] ?? ($summary['fiscal_period']['start'] ?? Carbon::now()->startOfMonth()->toDateString());
        $end = $dateRange['end'] ?? Carbon::today()->toDateString();
        $periodLabel = $dateRange['label'] ?? 'الفترة الحالية';

        $detectedCat = $this->detectCategoryFromText($normalized);
        $query = $user->expenses()->whereDate('date', '>=', $start)->whereDate('date', '<=', $end);

        if ($detectedCat) {
            $catTotal = round((float) (clone $query)->where('category', $detectedCat)->sum('amount'), 2);
            $catLabel = self::CATEGORY_LABELS[$detectedCat];
            $reply = "صرفت في بند «{$catLabel}» خلال {$periodLabel} " . number_format($catTotal, 2) . ' ج.م.';

            return [
                'reply' => $reply,
                'thinking_steps' => [
                    "تحديد تصنيف («{$catLabel}») والنطاق الزمني ({$start} إلى {$end}).",
                ],
                'intent' => 'spending_analysis',
                'link' => ['label' => "عرض مصاريف {$catLabel}", 'href' => "/money?tab=expenses&cat={$detectedCat}"],
                'context' => ['last_intent' => 'spending_analysis', 'last_category' => $detectedCat],
            ];
        }

        $expenses = $query->get();
        $total = round((float) $expenses->sum('amount'), 2);
        $byCat = $expenses->groupBy('category')->map(fn ($items) => round((float) $items->sum('amount'), 2))->sortDesc();
        $topCat = $byCat->keys()->first();
        $topAmt = $topCat ? $byCat->get($topCat) : 0;

        if ($total <= 0) {
            $reply = "مفيش مصاريف مسجلة خلال {$periodLabel}.";
        } else {
            $topName = self::CATEGORY_LABELS[$topCat] ?? 'متنوع';
            $reply = "إجمالي مصروفاتك خلال {$periodLabel}: " . number_format($total, 2) . ' ج.م. أعلى بند صرف هو «' . $topName . '» بمبلغ ' . number_format($topAmt, 2) . ' ج.م.';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => ["تجميع مصاريف {$periodLabel} ({$start} ➔ {$end}) وتحديد أعلى تصنيف."],
            'intent' => 'spending_analysis',
            'link' => ['label' => 'مراجعة المصاريف', 'href' => '/money?tab=expenses'],
            'context' => ['last_intent' => 'spending_analysis'],
        ];
    }

    private function handleExpenseDraft(User $user, string $raw, string $normalized): array
    {
        $amount = $this->extractFirstNumber($normalized);
        if ($amount === null || $amount < 0.01) {
            return [
                'reply' => 'اكتب المبلغ اللي عايز تسجله بشكل واضح (مثلاً: «صرفت 85 جنيه كافيه»).',
                'thinking_steps' => ['لم يُذكر مبلغ صالح للتسجيل.'],
                'intent' => 'expense_draft',
            ];
        }
        if ($amount > 999999999.99) {
            return [
                'reply' => 'الحد الأقصى للمبلغ هو 999,999,999.99 ج.م، عشان كده ما قدرتش أجهز المصروف.',
                'thinking_steps' => ['فحص حد الأمان للمبلغ: تجاوز 999,999,999.99 ج.م.'],
                'intent' => 'expense_draft',
            ];
        }

        // 1. فحص قاموس التصنيفات الثابت أولاً
        $category = $this->detectCategoryFromText($normalized);
        $aliasMatch = null;

        // 2. البحث في ذاكرة الأسماء الشخصية للمستخدم (User Alias Memory)
        $userAliases = AssistantUserAlias::where('user_id', $user->id)->get();
        foreach ($userAliases as $al) {
            if (str_contains($normalized, $al->alias_normalized)) {
                $category = $al->category;
                $aliasMatch = $al->alias_normalized;
                break;
            }
        }

        // 3. استخراج الاسم المقترح للمصروف
        $candidateAlias = $this->extractMerchantOrPlace($raw, $normalized);
        $title = $candidateAlias ?: ($category ? self::CATEGORY_LABELS[$category] : 'مصروف يومي');

        // 4. لو الاسم غير معروف وليس له تصنيف واضح: اطلب تعليمه مرة واحدة واحفظه في قاموس المستخدم
        if ($category === null && $candidateAlias !== null) {
            return [
                'reply' => "مش عارف «{$candidateAlias}» ده تبع تصنيف إيه. اختار التصنيف الصح عشان أحفظهولك وأسجل الـ " . number_format($amount, 2) . ' ج.م على طول:',
                'thinking_steps' => [
                    "استخراج المبلغ (" . number_format($amount, 2) . " ج.م) واسم المكان «{$candidateAlias}».",
                    'الاسم غير موجود في قاموس حسابك الشخصي بعد — طلب تعليم لمرة واحدة.',
                ],
                'intent' => 'expense_draft',
                'alias_prompt' => [
                    'alias' => $candidateAlias,
                    'phrase' => $raw,
                    'categories' => [
                        ['id' => 'food', 'label' => 'أكل'],
                        ['id' => 'transport', 'label' => 'مواصلات'],
                        ['id' => 'shopping', 'label' => 'تسوق'],
                        ['id' => 'bills', 'label' => 'فواتير'],
                        ['id' => 'health', 'label' => 'صحة'],
                        ['id' => 'other', 'label' => 'أخرى'],
                    ],
                ],
            ];
        }

        $finalCategory = $category ?: 'other';
        $catLabel = self::CATEGORY_LABELS[$finalCategory] ?? 'أخرى';
        $date = Carbon::today()->toDateString();

        $thinking = [
            'استخراج المبلغ (' . number_format($amount, 2) . " ج.م) والتصنيف ({$catLabel}).",
        ];
        if ($aliasMatch) {
            $thinking[] = "تم التعرف تلقائياً على «{$aliasMatch}» من قاموسك المتعلّم!";
        }
        $thinking[] = 'تجهيز طلب الإذن الصريح قبل الحفظ.';

        return [
            'reply' => "جهزتلك المصروف: «{$title}» ({$catLabel}) بمبلغ " . number_format($amount, 2) . ' ج.م بتاريخ النهاردة. تسمحلي أسجله؟',
            'thinking_steps' => $thinking,
            'intent' => 'expense_draft',
            'permission_action' => [
                'type' => 'create_expense',
                'label' => 'اسمح بتسجيل المصروف',
                'summary' => "{$title} ({$catLabel}) — " . number_format($amount, 2) . ' ج.م',
                'payload' => [
                    'title' => $title,
                    'amount' => $amount,
                    'category' => $finalCategory,
                    'date' => $date,
                ],
            ],
            'context' => ['last_intent' => 'expense_draft'],
        ];
    }

    private function detectCategoryFromText(string $n): ?string
    {
        if (preg_match('/(اكل|مطعم|كافيه|قهوه|فطار|غدا|عشا|سوبر ماركت|شاي|سندوتش)/u', $n)) return 'food';
        if (preg_match('/(اوبر|تاكسي|بنزين|مواصلات|مترو|ميكروباص)/u', $n)) return 'transport';
        if (preg_match('/(كهربا|غاز|نت|فاتوره|فواتير|شحن|رصيد|ميه)/u', $n)) return 'bills';
        if (preg_match('/(دوا|صيدليه|دكتور|علاج|كشف)/u', $n)) return 'health';
        if (preg_match('/(ايجار|سكن|صيانه)/u', $n)) return 'housing';
        if (preg_match('/(سينما|خروجه|ترفيه|بلايستيشن)/u', $n)) return 'entertainment';
        if (preg_match('/(شوبينج|لبس|طلبات|تسوق)/u', $n)) return 'shopping';
        return null;
    }

    private function extractMerchantOrPlace(string $raw, string $normalized): ?string
    {
        if (preg_match('/(?:عند|من|في|لـ|ل)\s+([\p{Arabic}a-zA-Z0-9\s]{2,25})/u', $normalized, $m)) {
            $candidate = trim(preg_replace('/\b(جنيه|النهارده|امبارح|بكره)\b/u', '', $m[1]));
            if (mb_strlen($candidate, 'UTF-8') >= 2 && !is_numeric($candidate)) {
                return $candidate;
            }
        }
        return null;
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
        if (preg_match('/(\d+)\s*(يوم|ايام)/u', $normalized, $m)) $days = max(3, min(365, (int) $m[1]));
        elseif (preg_match('/(\d+)\s*(اسبوع|اسابيع)/u', $normalized, $m)) $days = max(7, min(365, (int) $m[1] * 7));
        elseif (preg_match('/(\d+)\s*(شهر|شهور)/u', $normalized, $m)) $days = max(14, min(365, (int) $m[1] * 30));
        elseif (str_contains($normalized, 'اسبوعين')) $days = 14;
        elseif (str_contains($normalized, 'شهرين')) $days = 60;
        elseif (str_contains($normalized, 'اسبوع')) $days = 7;

        $dailyMinutes = 30;
        if (preg_match('/(\d+)\s*(دقيقه|دقايق)/u', $normalized, $m)) $dailyMinutes = max(15, min(180, (int) $m[1]));
        elseif (str_contains($normalized, 'نص ساعه')) $dailyMinutes = 30;
        elseif (str_contains($normalized, 'ساعه')) $dailyMinutes = 60;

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
        $patterns = $this->goalService->detectPatterns($user->id);
        $bestTimeHint = ($patterns['total_completed'] ?? 0) > 0 ? " أنسب وقت لإنجازك حسب سلوكك: {$patterns['best_time']}." : '';
        $playbooks = $this->goalService->getPlaybooks();
        $domainLabel = $playbooks[$domain]['name'] ?? 'هدف عام';

        $reply = "جهزتلك خطة «{$cleanTitle}» ({$domainLabel}): {$days} مهمة يومية لمدة {$dailyMinutes} دقيقة، وتوصل يوم {$deadline}.{$bestTimeHint}";
        if ($existingActive) {
            $reply .= " تنبيه: هدفك الحالي «{$existingActive->title}» هيتأرشف مش هيتحذف.";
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
            'thinking_steps' => [
                "تحديد المجال ({$domainLabel}) وحساب الوتيرة ({$days} يوم × {$dailyMinutes} دقيقة).",
                'مراعاة نمط إنجازك الشخصي والهدف النشط الحالي.',
                'تجهيز كارت الإذن الصريح قبل الإنشاء.',
            ],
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
        // لا تخطف رسائل النقاش أو طلب الرأي حتى لو ذكرت فيها كلمة "يوم"
        if (preg_match('/(?:رايك|فورمات|اقتراح|بدردش|فكره|تيكنيكال|كونتينت)/u', $normalized)) {
            return null;
        }
        $hasAdjustVerb = preg_match('/(?:^|\s)(?:خليها|عدّل|عدل|غيرها|غير|بدل)(?:\s|$)/u', $normalized) === 1;
        $hasDurationValue = preg_match('/(?:\d+\s*(?:يوم|ايام|اسبوع|اسابيع|شهر|شهور|دقيقه|دقايق)|اسبوعين|شهرين)/u', $normalized) === 1;
        if (!$hasAdjustVerb || !$hasDurationValue) {
            return null;
        }
        $payload = $pendingAction['payload'] ?? [];
        if (empty($payload)) return null;

        $days = Carbon::parse($payload['start_date'])->diffInDays(Carbon::parse($payload['deadline'])) + 1;
        if (preg_match('/(\d+)\s*(يوم|ايام)/u', $normalized, $m)) $days = max(3, min(365, (int) $m[1]));
        elseif (preg_match('/(\d+)\s*(اسبوع|اسابيع)/u', $normalized, $m)) $days = max(7, min(365, (int) $m[1] * 7));
        elseif (preg_match('/(\d+)\s*(شهر|شهور)/u', $normalized, $m)) $days = max(14, min(365, (int) $m[1] * 30));

        $dailyMinutes = (int) ($payload['daily_minutes'] ?? 30);
        if (preg_match('/(\d+)\s*(دقيقه|دقايق)/u', $normalized, $m)) $dailyMinutes = max(15, min(180, (int) $m[1]));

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
            'reply' => "عدّلت المسودة: «{$payload['title']}» في {$days} يوم ({$dailyMinutes} دقيقة/يوم)، وتوصل يوم {$payload['deadline']}. تسمحلي أعتمدها؟",
            'thinking_steps' => ["تعديل مسودة الخطة من الذاكرة إلى {$days} يوم و{$dailyMinutes} دقيقة/يوم."],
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
                'thinking_steps' => ['لا يوجد هدف نشط حالياً.'],
                'intent' => 'plan_status',
                'link' => ['label' => 'افتح خطتي', 'href' => '/plan'],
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
            'thinking_steps' => ["سحب حالة الهدف من مصدر الحقيقة الموحد: {$done} من {$total} ({$pct}%)."],
            'intent' => 'plan_status',
            'link' => ['label' => 'افتح خطتي', 'href' => '/plan'],
            'context' => ['last_intent' => 'plan_status'],
        ];
    }

    private function handleLowEnergy(User $user): array
    {
        $stats = $this->goalService->getDashboardStats($user->id);
        $task = $stats['low_energy_task'] ?? null;

        if (!$task) {
            return [
                'reply' => 'معندكش مهام متبقية دلوقتي — خد راحة ومكملين بكرة.',
                'thinking_steps' => ['لا توجد مهام معلقة حالياً.'],
                'intent' => 'low_energy',
            ];
        }

        return [
            'reply' => "ولا يهمك، نحافظ على سلسلتك ({$stats['streak']} يوم). دي أصغر خطوة النهاردة: «{$task->title}» ({$task->duration_minutes} دقيقة بس). تحب نخلصها؟",
            'thinking_steps' => ['اختيار أصغر مهمة معلقة لحماية السلسلة اليومية.'],
            'intent' => 'low_energy',
            'permission_action' => [
                'type' => 'complete_task',
                'label' => "تمت المهمة (+{$task->xp_earned} XP)",
                'summary' => $task->title,
                'payload' => ['task_id' => $task->id],
            ],
        ];
    }

    private function handleRebalanceDraft(User $user, array $summary): array
    {
        $goal = $summary['active_goal'] ?? null;
        if (!$goal) return $this->handlePlanStatus($user, $summary);

        $overdueCount = GoalTask::where('goal_id', $goal->id)
            ->where('status', '!=', 'completed')
            ->whereDate('scheduled_date', '<', Carbon::today()->toDateString())
            ->count();

        if ($overdueCount === 0) {
            return [
                'reply' => "جدول «{$goal->title}» منتظم ومفيش أي مهام متأخرة.",
                'thinking_steps' => ['عدد المهام الفائتة: 0.'],
                'intent' => 'rebalance_draft',
            ];
        }

        return [
            'reply' => "عندك {$overdueCount} مهام فاتوا في «{$goal->title}». تسمحلي أعيد توزيعهم على الأيام الجاية عشان متتضغطش؟",
            'thinking_steps' => ["اكتشاف {$overdueCount} مهام متأخرة وطلب إذن إعادة التوزيع."],
            'intent' => 'rebalance_draft',
            'permission_action' => [
                'type' => 'rebalance_goal',
                'label' => 'اسمح بإعادة التوزيع',
                'summary' => "إعادة جدولة {$overdueCount} مهام فائتة",
                'payload' => ['goal_id' => $goal->id],
            ],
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
                'thinking_steps' => ['لا توجد مهام معلقة حالياً.'],
                'intent' => 'split_task_draft',
            ];
        }

        return [
            'reply' => "شايف إن «{$task->title}» ({$task->duration_minutes} دقيقة) تقيلة شوية. تسمحلي أقسمها لـ 3 خطوات صغيرة تبدأ بـ 5 دقايق؟",
            'thinking_steps' => ['اختيار أثقل مهمة معلقة وتجهيز تقسيمها لـ 3 خطوات متساوية الـ XP.'],
            'intent' => 'split_task_draft',
            'permission_action' => [
                'type' => 'split_task',
                'label' => 'اسمح بتقسيم المهمة',
                'summary' => $task->title . ' ➔ 3 خطوات',
                'payload' => ['task_id' => $task->id],
            ],
        ];
    }

    private function handleRewardsStatus(User $user): array
    {
        $available = $this->goalService->getAvailableXp($user->id);
        $nextReward = GoalReward::where('user_id', $user->id)->where('is_claimed', false)->orderBy('xp_required')->first();

        $reply = "معاك حالياً {$available} XP متاحة للاستبدال.";
        if ($nextReward) {
            $diff = max(0, $nextReward->xp_required - $available);
            $reply .= $diff === 0
                ? " تقدر تستلم مكافأتك «{$nextReward->title}» دلوقتي!"
                : " ناقصك {$diff} نقطة عشان تستلم «{$nextReward->title}».";
        }

        return [
            'reply' => $reply,
            'thinking_steps' => ['حساب رصيد النقاط المتاح ومقارنته بأقرب مكافأة.'],
            'intent' => 'rewards_status',
            'link' => ['label' => 'افتح المكافآت', 'href' => '/plan'],
        ];
    }

    private function handleStudioResearch(User $user, string $raw, string $normalized, array $context): array
    {
        $keyword = trim(preg_replace('/^(ابحث|دور|دورلي|هات|اقترح)\s+(عن|على|لي)?\s*(ترندات|ترند|افكار|فيديوهات)?\s*(عن)?/u', '', $raw));
        $keyword = trim(str_replace(['شورتس', 'ريلز', 'في مصر', 'في السعودية'], '', $keyword));

        // حارس نقاء المواضيع: عدم قبول جمل النفي أو الإشارات الحوارية أو الجمل الطويلة ككلمة بحث
        if ($keyword !== '' && !$this->nlp->isCleanResearchKeyword($keyword, $normalized)) {
            $rememberedIdea = $this->findRememberedIdea($user, $normalized, $context);
            if ($rememberedIdea || ($context['last_intent'] ?? '') === 'idea_critique') {
                return $this->handleIdeaCritique($user, $raw, $normalized, $context);
            }

            return [
                'reply' => 'فهمت إنك مش بتطلب بحث يوتيوب عام دلوقتي — قولي إيه الفكرة أو الموضوع اللي عايزنا نتكلم فيه أو عدّلي عليه ونكمل سوا.',
                'thinking_steps' => [
                    'تفعيل حارس نقاء المواضيع: رفض تحويل جملة حوارية أو منفيّة إلى عنوان بحث.',
                    'إبقاء النقاش مفتوحاً بدون افتراض بحث يوتيوب.',
                ],
                'intent' => 'idea_critique',
                'context' => array_filter([
                    'last_intent' => 'idea_critique',
                    'last_idea_text' => $rememberedIdea,
                ]),
            ];
        }

        if ($keyword === '' && !empty($context['last_topic'])) {
            $keyword = $context['last_topic'];
        }
        if ($keyword === '') {
            return [
                'reply' => 'اكتب اسم المجال اللي عايزني أبحثلك فيه (مثلاً: «دور على ترندات التجارة الإلكترونية»).',
                'thinking_steps' => ['مطلوب تحديد اسم المجال للبحث.'],
                'intent' => 'studio_research',
            ];
        }

        $region = str_contains($normalized, 'السعوديه') ? 'SA' : (str_contains($normalized, 'الامارات') ? 'AE' : 'EG');
        $format = (str_contains($normalized, 'شورتس') || str_contains($normalized, 'ريلز')) ? 'shorts' : 'all';

        try {
            // تم إصلاح اسم الدالة الصحيح researchTopic
            $res = $this->studioService->researchTopic($user, $keyword, $region, $format);
            $ideas = array_slice($res['ideas'] ?? [], 0, 3);
            $topTitle = $ideas[0]['title'] ?? "أفكار حول {$keyword}";
            $topHook = $ideas[0]['hook'] ?? '';
            $sugCount = count($res['suggestions'] ?? []);

            return [
                'reply' => "حللت بحث الجمهور ({$sugCount} مؤشر بحث) والفيديوهات الصاعدة في «{$keyword}». أقوى فكرة مقترحة: «{$topTitle}»" . ($topHook ? " — البداية: {$topHook}" : ''),
                'thinking_steps' => [
                    "سحب اقتراحات يوتيوب وترندات {$region} لموضوع «{$keyword}».",
                    'تقييم الأفكار الأعلى جاذبية وترشيح الأفضل.',
                ],
                'intent' => 'studio_research',
                'link' => ['label' => 'افتح أدوات المحتوى كاملة', 'href' => '/goals/studio?tab=research&domain=content'],
                'context' => ['last_intent' => 'studio_research', 'last_topic' => $keyword],
            ];
        } catch (\Throwable) {
            return [
                'reply' => "تعذر جلب نتائج البحث لـ «{$keyword}» مؤقتاً، تقدر تجرب من صفحة الأدوات مباشرة.",
                'thinking_steps' => ['فشل مؤقت في الاتصال بمصادر البحث الخارجية.'],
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
                'thinking_steps' => ['في انتظار رابط الفيديو أو نص الدرس للتلخيص.'],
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
                'thinking_steps' => ['فحص أمان الرابط واستخراج النقاط الرئيسية وتجهيز جدول المراجعة المتباعدة.'],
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
                'thinking_steps' => ['فشل التحقق من الرابط.'],
                'intent' => 'study_summarize',
            ];
        }
    }

    private function handleAppGuide(string $normalized): array
    {
        if (str_contains($normalized, 'قسط')) {
            return [
                'reply' => 'عشان تضيف قسط: افتح «الفلوس» ➔ تبويب «أقساط» ➔ «+ أضف قسط» وحدد القيمة وتاريخ الاستحقاق.',
                'thinking_steps' => ['توجيه لصفحة الأقساط داخل شاشة الفلوس.'],
                'intent' => 'app_guide',
                'link' => ['label' => 'روح للأقساط', 'href' => '/money?tab=installments'],
            ];
        }

        return [
            'reply' => 'ابدأ بخطوتين: ١) سجّل مرتبك ويوم القبض في «الفلوس»، ٢) قولي هنا عايز توصل لإيه وأنا أجهزلك خطتك اليومية بضغطة واحدة.',
            'thinking_steps' => ['توضيح خطوات البداية السريعة في التطبيق.'],
            'intent' => 'app_guide',
            'link' => ['label' => 'افتح شاشة الفلوس', 'href' => '/money'],
        ];
    }

    /**
     * التعامل الذكي مع العبارات غير المؤكدة أو الخارجة عن النطاق + التعلّم النشط
     */
    private function handleAmbiguousOrUnknown(string $raw, array $nlpResult, bool $isAmbiguous): array
    {
        $candidates = array_slice($nlpResult['candidates'] ?? [], 0, 2);

        if ($isAmbiguous && !empty($candidates)) {
            $options = array_map(fn ($c) => [
                'intent' => $c['intent'],
                'label' => $c['label'],
                'phrase' => $raw,
            ], $candidates);

            return [
                'reply' => "مش متأكد 100% تقصد إيه بـ «{$raw}». اختار المعنى الصح عشان أرد عليك وأتعلّم الكلمة دي للمرات الجاية:",
                'thinking_steps' => [
                    'نسبة الثقة غير كافية لحسم معنى واحد (' . ($nlpResult['confidence'] ?? 0) . '%).',
                    'عرض أقرب احتمالين للتعلّم النشط من المستخدم.',
                ],
                'intent' => 'ambiguous',
                'clarify_options' => $options,
            ];
        }

        // خارج النطاق تماماً — اعتراف صريح مع اقتراح التعلّم لو المقصود أمر داخل التطبيق
        $fallbackOptions = [
            ['intent' => 'daily_budget', 'label' => 'فاضلي كام النهاردة؟', 'phrase' => $raw],
            ['intent' => 'root_cause_budget', 'label' => 'فلوسي راحت فين؟', 'phrase' => $raw],
            ['intent' => 'plan_create_draft', 'label' => 'اعمل خطة لهدف جديد', 'phrase' => $raw],
        ];

        return [
            'reply' => "أنا مساعد VANTA الشخصي المتخصص في فلوسك وأقساطك وأهدافك اليومية، ومقدرتش أربط جملة «{$raw}» بحسابك. لو قصدك حاجة في البرنامج اختارها من هنا عشان أتعلّم أسلوب كلامك:",
            'thinking_steps' => [
                'درجة التطابق أقل من عتبة الثقة الدنيا (' . ($nlpResult['confidence'] ?? 0) . '%).',
                'الالتزام بعدم التخمين وتوضيح نطاق التخصص مع إتاحة التعليم السريع.',
            ],
            'intent' => 'out_of_domain',
            'clarify_options' => $fallbackOptions,
        ];
    }

    private function executeCreateGoal(User $user, array $payload): array
    {
        $allowedDomains = array_keys($this->goalService->getPlaybooks());
        $domain = in_array($payload['domain'] ?? 'general', $allowedDomains, true) ? $payload['domain'] : 'general';

        $goal = DB::transaction(function () use ($user, $payload, $domain) {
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

    /**
     * ألجواريزم تحديد هدف الرد عند استخدام الـ Swipe-to-Reply على رسالة بعينها
     */
    private function tryHandleExplicitReplyTarget(User $user, string $raw, string $normalized, array $replyTarget, array $context): ?array
    {
        $targetText = $replyTarget['text'] ?? '';
        $targetRole = $replyTarget['role'] ?? 'assistant';
        $targetIntent = $replyTarget['intent'] ?? null;

        // 1. لو بيرد على رسالة مساعد تحتوي نقاط أو تقييم وطلب شرح/تفصيل/مثال لنقطة محددة
        $asksExplanation = preg_match('/(?:اشرح|وضح|تفصيل|مش فاهم|يعني ايه|يعني إيه|ازاي|إزاي|مثال|ليه|مش مقتنع|نقطه|الحته دي|الجزء ده)/u', $normalized) === 1;
        $pointIdx = $this->nlp->extractPointIndex($normalized);

        if ($targetRole === 'assistant' && ($asksExplanation || $pointIdx !== null)) {
            $lines = preg_split('/\R+/u', trim($targetText)) ?: [];
            $bullets = array_values(array_filter($lines, function ($line) {
                $t = trim($line);
                return $t !== '' && (
                    str_starts_with($t, '•')
                    || preg_match('/^[1-9١-٩][\)\.\-]/u', $t) === 1
                    || str_contains($t, 'نقطة واحدة')
                );
            }));

            $picked = null;
            if (!empty($bullets)) {
                if ($pointIdx === -1) {
                    $picked = end($bullets);
                } elseif ($pointIdx !== null && isset($bullets[$pointIdx - 1])) {
                    $picked = $bullets[$pointIdx - 1];
                } else {
                    $picked = $bullets[0];
                }
            } else {
                $picked = $replyTarget['excerpt'] ?? mb_substr($targetText, 0, 140, 'UTF-8');
            }

            $cleanPicked = trim(str_replace('**', '', (string) $picked));
            $remembered = $context['last_idea_text'] ?? $this->findRememberedIdea($user, $normalized, $context);

            $reply = "بخصوص النقطة اللي شاورت عليها:\n> «{$cleanPicked}»\n\n"
                . "الفكرة العملية هنا إن المشاهد العادي مش بيتعلق بشرح الأداة نفسها قد ما بيتعلق بـ **تحوّل الموقف قدامه**: تبدأ بأول 5 ثواني تحكي الموقف اللي عطّلك، وبعدها تورّيه الخطوة اللي حلت المشكلة فعلياً في يومك — ساعتها الإعلان أو الفكرة يبانوا كأنهم نصيحة من صديق مش كلام تقني أو بيع مباشر.\n\n"
                . 'لو حابب نطبّق النقطة دي على موقف أو برنامج معين في بالك، قولي المثال ونظبطه سوا.';

            return [
                'reply' => $reply,
                'thinking_steps' => [
                    "ربط الرد بالرسالة المقتبسة (#{$replyTarget['id']}) واستخراج النقطة المطلوبة.",
                    'تقديم شرح تطبيقي مخصص لنفس الجزء بدون الخروج عن مسار الحوار.',
                ],
                'intent' => 'idea_critique',
                'context' => array_filter([
                    'last_intent' => 'idea_critique',
                    'last_idea_text' => $remembered,
                ]),
            ];
        }

        // 2. لو عمل Reply على رسالة الفورمات/الفكرة نفسها (أو على تقييمها)
        $isIdeaThread = $targetRole === 'user' || in_array($targetIntent, ['idea_critique', 'strategic_brand_niche'], true);
        if ($isIdeaThread) {
            $sourceIdea = $targetRole === 'user' ? $targetText : ($context['last_idea_text'] ?? $this->findRememberedIdea($user, $normalized, $context));
            if ($sourceIdea) {
                if ($this->nlp->isAffirmativeReply($normalized) || str_contains($normalized, '3 افكار') || str_contains($normalized, '٣ افكار') || str_contains($normalized, 'حلقات')) {
                    return $this->handleIdeaEpisodes($user, $sourceIdea, $context);
                }

                $context['last_idea_text'] = $sourceIdea;
                return $this->handleIdeaCritique($user, $raw, $normalized, $context, $replyTarget);
            }
        }

        return null;
    }

    /**
     * ألجواريزم تتبّع حالة الحوار والعروض المفتوحة (Dialogue State & Pending Offer Resolver)
     */
    private function tryResolvePendingOffer(User $user, string $raw, string $normalized, array $pendingOffer, array $context): ?array
    {
        $offerType = $pendingOffer['type'] ?? '';
        if ($offerType !== 'brainstorm_episodes') {
            return null;
        }

        $ideaText = (string) ($pendingOffer['idea_text'] ?? ($context['last_idea_text'] ?? ''));

        // أ) موافقة على العرض: نولّد 3 أفكار حلقات متفصلة على نفس الفورمات
        if ($this->nlp->isAffirmativeReply($normalized)) {
            return $this->handleIdeaEpisodes($user, $ideaText, $context);
        }

        // ب) رفض العرض أو تصحيح الاتجاه: نقفل العرض ونكمل النقاش في الفورمات نفسه بدون تشغيل البحث العام
        if ($this->nlp->isNegativeOrRedirectReply($normalized)) {
            $recovered = $ideaText !== '' ? $ideaText : ($this->findRememberedIdea($user, $normalized, $context) ?? '');
            $ideaPreview = $recovered !== ''
                ? mb_substr(preg_replace('/\s+/u', ' ', trim($recovered)) ?: '', 0, 85, 'UTF-8') . '...'
                : 'الفورمات اللي طرحته';

            return [
                'reply' => "تمام يا بطل، نلغي اقتراح أفكار الحلقات دلوقتي ونخلّي كلامنا مركز على الفورمات نفسه («{$ideaPreview}»).\n\n"
                    . "قولي تحب نركّز على أي حتة فيه دلوقتي: قوة الفكرة نفسها، ولا طريقة دمج البراندنج والشركات فيها، ولا تعديل معين في بالك؟",
                'thinking_steps' => [
                    'التقاط رد النفي/التوجيه على العرض المفتوح (توليد 3 حلقات).',
                    'إغلاق العرض مؤقتاً والعودة المباشرة إلى سياق الفورمات الأصلي بدون بحث عشوائي.',
                ],
                'intent' => 'idea_critique',
                'context' => array_filter([
                    'last_intent' => 'idea_critique',
                    'last_idea_text' => $recovered !== '' ? $recovered : null,
                ]),
            ];
        }

        return null;
    }

    /**
     * ألجواريزم الذاكرة المرجعية العميقة لاسترجاع أصل الفكرة حتى 25 رسالة سابقة
     */
    private function findRememberedIdea(User $user, string $normalized, array $context, ?array $replyTarget = null): ?string
    {
        if ($replyTarget && ($replyTarget['role'] ?? '') === 'user' && mb_strlen($replyTarget['text'] ?? '', 'UTF-8') > 30) {
            return $replyTarget['text'];
        }
        if (!empty($context['last_idea_text'])) {
            return (string) $context['last_idea_text'];
        }

        $prevUserMsgs = AssistantMessage::where('user_id', $user->id)
            ->where('role', 'user')
            ->orderByDesc('id')
            ->take(25)
            ->get();

        foreach ($prevUserMsgs as $pm) {
            $pmNorm = $this->nlp->normalizeArabic((string) $pm->message);
            if (
                $pmNorm !== $normalized
                && mb_strlen($pmNorm, 'UTF-8') > 35
                && !$this->nlp->isNegativeOrRedirectReply($pmNorm)
                && !$this->nlp->hasBackReference($pmNorm)
                && !str_contains($pmNorm, 'بدردش')
            ) {
                return (string) $pm->message;
            }
        }

        return null;
    }

    /**
     * ألجواريزم توليد 3 أفكار حلقات متفصلة على مقاس فورمات المستخدم
     */
    private function handleIdeaEpisodes(User $user, string $ideaText, array $context): array
    {
        $norm = $this->nlp->normalizeArabic($ideaText);
        $mentionsVanta = str_contains($norm, 'vanta') || str_contains($norm, 'فانتا');
        $appHero = $mentionsVanta ? 'تطبيق VANTA' : 'الأداة أو البرنامج اللي بتستخدمه';

        $episodes = [
            "1) **الحلقة الأولى (حل مشكلة تشتت اليوم والمصاريف):**\n   • البداية: «إزاي يومك بيضيع بين المهام والفلوس وانت شغال مبرمج ومش حاسس؟»\n   • الحل العملي: فتح {$appHero} قدام الكاميرا، تقسيم اليوم بواقعية في دقيقة واحدة بدون كلام تقني.",
            "2) **الحلقة التانية (حل مشكلة نسيان الأهداف تحت ضغط الشغل):**\n   • البداية: «ليه 90% من خطط المذاكرة أو المشاريع بتقف في اليوم الرابع؟»\n   • الحل العملي: تجربة قاعدة أصغر خطوة + تتبع الإنجاز يوم بيوم بطريقة تحكي قصتك الشخصية.",
            "3) **الحلقة التالتة (فكرة برمجة مبسطة لحل أزمة حقيقية):**\n   • البداية: «مشكلة قابلتني النهاردة في شغلي وقررت أعملها برنامج يحلها في 10 دقايق»\n   • الحل العملي: تحكي المشكلة والنتيجة النهائية للمشاهد العادي من غير ما تغرقه في سطور الكود.",
        ];

        return [
            'reply' => "ممتاز، دي **٣ أفكار حلقات جاهزة متفصلة على نفس الفورمات بتاعك** (مشكلة حقيقية ➔ الحل العملي بدون تعقيد تقني):\n\n"
                . implode("\n\n", $episodes)
                . "\n\nتحب نكتب سكريبت كامل لأي واحدة فيهم (قولي رقمها)، ولا نعدل الفورمات نفسه؟",
            'thinking_steps' => [
                'توليد أفكار حلقات مخصصة بناءً على قالب الفورمات (مشكلة ➔ حل ➔ منتج).',
                'الحفاظ على سياق الفورمات الأصلي داخل الذاكرة للمتابعة.',
            ],
            'intent' => 'idea_critique',
            'context' => array_filter([
                'last_intent' => 'idea_critique',
                'last_idea_text' => $ideaText !== '' ? $ideaText : ($context['last_idea_text'] ?? null),
            ]),
        ];
    }

    /**
     * خوارزمية مناقشة وتقييم الأفكار والفورمات (Idea & Format Evaluation Engine)
     */
    private function handleIdeaCritique(User $user, string $raw, string $normalized, array $context, ?array $replyTarget = null): array
    {
        $isMetaPushback = str_contains($normalized, 'بدردش')
            || str_contains($normalized, 'ده اقتراح')
            || $this->nlp->hasBackReference($normalized)
            || (mb_strlen($normalized, 'UTF-8') < 65 && (str_contains($normalized, 'كويس ولا') || str_contains($normalized, 'رايك') || str_contains($normalized, 'مقولتليش')));

        $targetText = $raw;
        $targetNorm = $normalized;

        if ($isMetaPushback) {
            $remembered = $this->findRememberedIdea($user, $normalized, $context, $replyTarget);
            if ($remembered) {
                $targetText = $remembered;
                $targetNorm = $this->nlp->normalizeArabic($remembered);
            }
        }

        // لو طلب صريح لأمثلة حلقات للفورمات بدون نفي
        if (!$this->nlp->isNegativeOrRedirectReply($normalized) && (str_contains($normalized, '3 افكار') || str_contains($normalized, '٣ افكار') || str_contains($normalized, 'امثله حلقات'))) {
            return $this->handleIdeaEpisodes($user, $targetText, $context);
        }

        $hasLifestyle = str_contains($targetNorm, 'حيا') || str_contains($targetNorm, 'يوم') || str_contains($targetNorm, 'بيتعاش') || str_contains($targetNorm, 'بتقابلني');
        $hasProblemSolving = str_contains($targetNorm, 'مشاكل') || str_contains($targetNorm, 'سولفنج') || str_contains($targetNorm, 'برامج') || str_contains($targetNorm, 'تطبيق');
        $hasNonTech = str_contains($targetNorm, 'مش هشرح تيكنيكال') || str_contains($targetNorm, 'مش تيكنيكال') || str_contains($targetNorm, 'تيكنيكال');
        $mentionsProduct = str_contains($targetNorm, 'vanta') || str_contains($targetNorm, 'فانتا') || str_contains($targetNorm, 'برنامج');

        $steps = [
            'تحديد وضع المحادثة: دردشة وتقييم فكرة (بدون فرض خطة أو تعديل جدول).',
            'تحليل عناصر الفكرة: الزاوية + أسلوب الطرح + قابلية الرعاية الإعلانية.',
            'استخلاص التقييم الصريح ونقطة التحسين العملية مع فتح عرض الحلقات.',
        ];

        if (!$hasLifestyle && !$hasProblemSolving && !$hasNonTech && !$mentionsProduct && mb_strlen($targetNorm, 'UTF-8') < 40) {
            return [
                'reply' => 'أكيد أنا معاك في الدردشة! احكيلي الفكرة أو الفورمات اللي في دماغك بتفاصيله وأنا هقولك بصراحة نقاط قوته، عيوبه، وهل مناسب للجمهور والشركات ولا لأ.',
                'thinking_steps' => $steps,
                'intent' => 'idea_critique',
                'context' => ['last_intent' => 'idea_critique'],
            ];
        }

        $strengths = [];
        if ($hasProblemSolving) {
            $strengths[] = '**قيمة الفكرة نفسها عالية:** الناس مش بتدور على شرح كود، الناس بتحب تشوف «مشكلة حقيقية بتواجههم في يومهم وإزاي اتحلت بأداة أو برنامج».';
        }
        if ($hasNonTech) {
            $strengths[] = '**إلغاء التعقيد التقني:** قرارك إنك تبعد عن الكلام التقني الجاف هيفتح لك جمهور أوسع بكتير من المبرمجين بس.';
        }
        if ($hasLifestyle) {
            $strengths[] = '**أسلوب الحياة اليومية:** ربط الفكرة بحياتك الواقعية بيبني ثقة سريعة وبيخلي المشاهد يحس إن الحل ده طبيعي ومش إعلان مباشر.';
        }
        if ($mentionsProduct) {
            $strengths[] = '**فرصة ممتازة مع الشركات والبراندات:** استخدامك لتطبيق عملي في القصة (زي ما اتكلمت عن تطبيق لحل مشكلة يومية) هو أنجح صيغة بتدفع فيها شركات البراندنج لأن المنتج بيظهر كـ «بطل لحل المشكلة» مش مجرد بانر إعلاني.';
        }
        if (empty($strengths)) {
            $strengths[] = '**الزاوية عملية وقريبة من الناس:** ربط الخبرة التقنية بحل مشكلة حقيقية دايماً أسهل في الانتشار وأجذب للرعايات.';
        }

        $riskTip = 'نقطة واحدة خلي بالك منها عشان الفورمات ينجح: لو كل حلقة بتحل مشكلة مختلفة تماماً ممكن الجمهور يتوه. ثبّت قالب من 3 خطوات في كل فيديو: ١) المشكلة اللي حصلتلك النهاردة ➔ ٢) ليه الحلول العادية فشلت ➔ ٣) التطبيق أو الأداة اللي حلتها والنتيجة قدام الكاميرا.';

        $reply = "تقييمي الصريح للفورمات ده: **فكرة ممتازة وعملية جداً وفرص نجاحها عالية**\n\n"
            . "ليه كويس:\n• " . implode("\n• ", $strengths)
            . "\n\n{$riskTip}\n\n"
            . 'تحب نطلع سوا أول ٣ أفكار حلقات بنفس الأسلوب ده، ولا في تعديل تاني في بالك نتناقش فيه؟';

        return [
            'reply' => $reply,
            'thinking_steps' => $steps,
            'intent' => 'idea_critique',
            'context' => [
                'last_intent' => 'idea_critique',
                'last_idea_text' => $targetText,
                'pending_offer' => [
                    'type' => 'brainstorm_episodes',
                    'idea_text' => $targetText,
                ],
            ],
        ];
    }

    /**
     * خوارزمية الاستشارة البشرية: كشف الفجوات + قيود المحتوى + مصفوفة التصنيفات التجارية للشركات
     */
    private function handleStrategicBrandNiche(User $user, string $raw, string $normalized, array $summary): array
    {
        $c = $this->nlp->extractGoalConstraints($normalized);
        $isNonTech = in_array('non_technical', $c['negations'], true);
        $contentCampaign = GrowthCampaign::where('user_id', $user->id)
            ->where('domain', 'content')
            ->latest()
            ->first();

        $steps = [
            'استخراج الهدف التجاري (جذب شركات البراندنج والديلات الإعلانية).',
            $isNonTech ? 'تطبيق قيد الأسلوب: محتوى تقني/برمجي مبسط بدون كلام تيكنيكال معقد.' : 'تحليل زاوية المحتوى الأنسب للرعايات.',
            $contentCampaign
                ? "فحص قناة المستخدم المربوطة («{$contentCampaign->title}») لتحديد الجاهزية."
                : 'فحص حساب المستخدم: لا توجد قناة محتوى مربوطة في مدير النمو بعد.',
            'بناء مصفوفة التصنيفات التجارية وخطة جاهزية 4 أسابيع مع طلب الإذن.',
        ];

        $parts = [];
        if ($c['topic'] === 'tech_programming' && $isNonTech) {
            $parts[] = "فهمتك تماماً: أنت عايز تقدّم محتوى في مساحة التقنية والبرمجة **بلغة الناس العادية وبدون كلام تيكنيكال معقد**، وفي نفس الوقت تتحط في تصنيف واضح لشركات الإعلانات عشان تقدر تمضي معاها ديل براندنج.";
        } elseif ($c['wants_sponsorship']) {
            $parts[] = 'هدفك هو تجهيز حسابك وقناتك عشان تجيب ديلات وشراكات مع شركات البراندنج والإعلانات.';
        } else {
            $parts[] = 'خلينا نرتب التموضع التجاري لمحتواك عشان يكون مفهوم للجمهور وللمعلنين.';
        }

        // تشخيص الجاهزية الحقيقية وما ينقص المستخدم الآن
        $gaps = [];
        if (!$contentCampaign || empty($contentCampaign->source_identifier)) {
            $gaps[] = 'ربط قناتك أو منصتك الأساسية لقياس ثبات المشاهدات والجمهور المستهدف.';
        } else {
            $cur = (int) $contentCampaign->current_value;
            $gaps[] = "تثبيت هوية القناة («{$contentCampaign->title}» — الحالي {$cur}) في موضوع تجاري واحد بدل التشتت.";
        }
        $gaps[] = 'تحديد تصنيف إعلاني واضح في البايو والوصف (عشان وكالات الإعلانات تصنّفك صح).';
        $gaps[] = 'تجهيز ملف تعريفي مختصر بأرقامك للرعايات + 3 فيديوهات أمثلة تشبه إعلان البراند.';
        $gaps[] = 'إضافة إيميل بيزنس واضح للتواصل المباشر مع شركات البراندنج.';

        $parts[] = "إيه اللي ناقصك عشان توصل لديل:\n• " . implode("\n• ", $gaps);

        // مصفوفة التصنيفات التجارية حسب القيد والمجال
        if ($c['topic'] === 'tech_programming') {
            $parts[] = "أقوى 3 تصنيفات تجيب لك شركات بدون كلام تيكنيكال:\n"
                . "1) **تقنية الأعمال وأدوات الشغل:** تشرح إزاي التكنولوجيا والذكاء بيوفروا وقت وفلوس للموظف وصاحب المشروع — ده يجيب لك شركات البرمجيات، الاستضافة، والخدمات المالية.\n"
                . "2) **بناء المشاريع بدون كود:** إزاي تعمل موقع أو متجر أو نظام شغل بدون ما تكتب سطر كود — جمهورها أصحاب قرار وده أعلى سعر إعلان.\n"
                . "3) **تبسيط التكنولوجيا للقرار اليومي:** حكايات المنتجات والتطبيقات وتجربتها ببساطة — أوسع انتشار ومناسب لشركات الموبايل والاتصالات والبنوك الرقمية.";
        } else {
            $parts[] = "أنسب زوايا تصنّفك عند شركات الإعلانات:\n"
                . "1) **حلول عملية للمشاكل اليومية:** تجذب براندات الأدوات والتطبيقات.\n"
                . "2) **تجارب ومقارنات قرار الشراء:** أعلى تحويل للشركات وأسهل في بيع الديلات.\n"
                . "3) **قصص نجاح وتطوير البيزنس:** تجذب الرعايات المستمرة والمنصات التعليمية.";
        }

        $parts[] = 'تسمحلي أنشئ لك خطة 28 يوم في «خطتي» باسم «بناء تصنيف البراندات وتجهيز ملف الرعايات» بمهام يومية واضحة؟';

        $goalTitle = $isNonTech
            ? 'بناء تصنيف تقنية الأعمال وتجهيز ملف البراندنج'
            : 'تجهيز القناة والتصنيف لجذب شركات الإعلانات';

        $action = [
            'type' => 'create_goal',
            'label' => 'اسمح بإنشاء خطة البراندنج (4 أسابيع)',
            'summary' => "{$goalTitle} · 28 يوم · 30 دقيقة/يوم",
            'payload' => [
                'title' => $goalTitle,
                'domain' => 'content',
                'total_hours' => 14,
                'daily_minutes' => 30,
                'start_date' => Carbon::today()->toDateString(),
                'deadline' => Carbon::today()->addDays(27)->toDateString(),
                'target_amount' => null,
            ],
        ];

        return [
            'reply' => implode("\n\n", $parts),
            'thinking_steps' => $steps,
            'intent' => 'strategic_brand_niche',
            'permission_action' => $action,
            'link' => ['label' => 'افتح أدوات المحتوى للبحث', 'href' => '/goals/studio?tab=research&domain=content'],
            'context' => [
                'last_intent' => 'strategic_brand_niche',
                'pending_action' => $action,
            ],
        ];
    }

    /**
     * خوارزمية التنبؤ بيوم نفاد الرصيد (Burn-Rate & Zero-Day Predictor)
     */
    private function handleBurnRate(array $summary): array
    {
        if (!($summary['salary']['is_set'] ?? false)) {
            return $this->handleDailyBudget($summary);
        }

        $fiscalStart = Carbon::parse($summary['fiscal_period']['start']);
        $today = Carbon::today();
        $daysPassed = max(1, (int) $fiscalStart->diffInDays($today) + 1);
        $daysRemaining = max(1, (int) ($summary['fiscal_period']['days_remaining'] ?? 1));

        $spentSoFar = (float) ($summary['expenses']['fiscal_total'] ?? 0);
        $burnRate = round($spentSoFar / $daysPassed, 2);
        $availMonth = (float) ($summary['budget']['available_month'] ?? 0);
        $allowedToday = (float) ($summary['budget']['allowed_today'] ?? 0);

        if ($burnRate <= 0) {
            return [
                'reply' => 'لسه مفيش مصاريف كافية لحساب سرعة الصرف اليومية — مرتبك متأمن ومسموح لك النهاردة ' . number_format($allowedToday, 0) . ' ج.م.',
                'thinking_steps' => ['معدل الصرف اليومي = 0 ج.م حتى الآن.'],
                'intent' => 'burn_rate',
            ];
        }

        $daysUntilZero = $availMonth > 0 ? (int) floor($availMonth / $burnRate) : 0;
        $zeroDate = $today->copy()->addDays($daysUntilZero)->toDateString();

        if ($availMonth <= 0) {
            $reply = 'تنبيه: صافي المتاح خلص بالفعل وبمعدل صرفك (' . number_format($burnRate, 0) . ' ج.م/يوم) هتدخل في عجز متزايد لحد يوم القبض.';
        } elseif ($daysUntilZero < $daysRemaining) {
            $gapDays = $daysRemaining - $daysUntilZero;
            $reply = 'تحذير معدل الصرف: بتصرف بمتوسط ' . number_format($burnRate, 0) . ' ج.م في اليوم. لو كملت كده، فلوسك المتاحة (' . number_format($availMonth, 0) . " ج.م) هتخلص يوم {$zeroDate} — يعني قبل يوم القبض بـ {$gapDays} أيام! الصح تنزل صرفك لـ " . number_format($allowedToday, 0) . ' ج.م/يوم.';
        } else {
            $reply = 'وضعك سليم: معدل صرفك الحالي ' . number_format($burnRate, 0) . ' ج.م/يوم، وده هيكفيك لحد يوم القبض مرتاح (مسموحك اليومي ' . number_format($allowedToday, 0) . ' ج.م).';
        }

        return [
            'reply' => $reply,
            'thinking_steps' => [
                "حساب سرعة الصرف اليومية: " . number_format($spentSoFar, 0) . " ÷ {$daysPassed} أيام = " . number_format($burnRate, 0) . ' ج.م/يوم.',
                'مقارنة الأيام حتى الصفر (' . $daysUntilZero . ' يوم) مع المتبقي ليوم القبض (' . $daysRemaining . ' يوم).',
            ],
            'intent' => 'burn_rate',
            'link' => ['label' => 'تفاصيل الفلوس', 'href' => '/money'],
            'context' => ['last_intent' => 'burn_rate'],
        ];
    }

    /**
     * خوارزمية كشف المصاريف المتكررة شهرياً (Recurring Expense Detector)
     */
    private function handleRecurringCheck(User $user): array
    {
        $since = Carbon::today()->subDays(95)->toDateString();
        $expenses = $user->expenses()->whereDate('date', '>=', $since)->orderByDesc('date')->get();

        $grouped = [];
        foreach ($expenses as $e) {
            $key = $this->nlp->normalizeArabic((string) $e->title);
            if ($key === '') continue;
            $ym = Carbon::parse($e->date)->format('Y-m');
            $grouped[$key]['months'][$ym] = true;
            $grouped[$key]['title'] = $e->title;
            $grouped[$key]['amounts'][] = (float) $e->amount;
        }

        $recurring = [];
        foreach ($grouped as $item) {
            if (count($item['months']) >= 2) {
                $avg = round(array_sum($item['amounts']) / count($item['amounts']), 0);
                $recurring[] = "«{$item['title']}» (متكرر " . count($item['months']) . " شهور بمتوسط " . number_format($avg, 0) . ' ج.م)';
            }
        }

        $reply = empty($recurring)
            ? 'لسه مفيش مصاريف متكررة واضحة في آخر 3 شهور. كل ما تسجل مصاريفك بانتظام هقدر ألقطلك البنود الثابتة لوحدي.'
            : "لقطتلك المصاريف الثابتة اللي بتتكرر كل شهر:\n• " . implode("\n• ", array_slice($recurring, 0, 5)) . "\nتقدر تضيف المهم منها كالتزام شهري في تبويب الأقساط عشان يتحجز أوتوماتيك من مرتبك.";

        return [
            'reply' => $reply,
            'thinking_steps' => [
                'فحص مصاريف آخر 95 يوم وتجميع البنود المتكررة في أكثر من شهر.',
            ],
            'intent' => 'recurring_check',
            'link' => ['label' => 'افتح الأقساط والالتزامات', 'href' => '/money?tab=installments'],
        ];
    }

    /**
     * خوارزمية التعديل والحذف المرجعي (Reference Resolution): "امسح آخر مصروف / عدل آخر مبلغ"
     */
    private function handleMutationRef(User $user, string $normalized): array
    {
        $latestExpense = $user->expenses()->orderByDesc('id')->first();
        if (!$latestExpense) {
            return [
                'reply' => 'معندكش مصاريف مسجلة حالياً عشان أعدلها أو أمسحها.',
                'thinking_steps' => ['البحث عن آخر مصروف في الحساب: لا يوجد.'],
                'intent' => 'mutation_ref',
            ];
        }

        if (str_contains($normalized, 'امسح') || str_contains($normalized, 'احذف') || str_contains($normalized, 'شيل')) {
            return [
                'reply' => "آخر مصروف مسجل هو «{$latestExpense->title}» بمبلغ " . number_format((float) $latestExpense->amount, 2) . " ج.م (بتاريخ {$latestExpense->date->format('Y-m-d')}). تسمحلي أمسحه نهائياً؟",
                'thinking_steps' => [
                    "ربط الطلب المرجعي بآخر مصروف (#{$latestExpense->id} — {$latestExpense->title}).",
                    'طلب إذن صريح قبل الحذف.',
                ],
                'intent' => 'mutation_ref',
                'permission_action' => [
                    'type' => 'delete_expense',
                    'label' => 'اسمح بحذف المصروف',
                    'summary' => "حذف: {$latestExpense->title} (" . number_format((float) $latestExpense->amount, 2) . ' ج.م)',
                    'payload' => ['expense_id' => $latestExpense->id],
                ],
            ];
        }

        $newAmount = $this->extractFirstNumber($normalized);
        if ($newAmount === null || $newAmount < 0.01 || $newAmount > 999999999.99) {
            return [
                'reply' => "آخر مصروف هو «{$latestExpense->title}» بـ " . number_format((float) $latestExpense->amount, 2) . ' ج.م. قولي الرقم الجديد (مثلاً: «عدّل آخر مصروف لـ 120»).',
                'thinking_steps' => ['تحديد آخر مصروف لكن لم يُذكر المبلغ الجديد بشكل صحيح.'],
                'intent' => 'mutation_ref',
            ];
        }

        return [
            'reply' => "تسمحلي أعدّل آخر مصروف («{$latestExpense->title}») من " . number_format((float) $latestExpense->amount, 2) . ' ج.م إلى ' . number_format($newAmount, 2) . ' ج.م؟',
            'thinking_steps' => [
                "ربط الطلب بآخر مصروف (#{$latestExpense->id}) واستخراج المبلغ الجديد (" . number_format($newAmount, 2) . ' ج.م).',
                'التحقق من حدود الأمان وطلب الإذن.',
            ],
            'intent' => 'mutation_ref',
            'permission_action' => [
                'type' => 'update_expense',
                'label' => 'اسمح بتعديل المصروف',
                'summary' => "{$latestExpense->title}: " . number_format((float) $latestExpense->amount, 2) . ' ➔ ' . number_format($newAmount, 2) . ' ج.م',
                'payload' => ['expense_id' => $latestExpense->id, 'amount' => $newAmount],
            ],
        ];
    }

    private function executeDeleteExpense(User $user, array $payload): array
    {
        $expense = Expense::where('user_id', $user->id)->findOrFail((int) ($payload['expense_id'] ?? 0));
        $title = $expense->title;
        $expense->delete();

        return [
            'message' => "تم حذف مصروف «{$title}» وتحديث رقم النهاردة.",
            'redirect_href' => '/money?tab=expenses',
            'redirect_label' => 'راجع المصاريف في الفلوس',
        ];
    }

    private function executeUpdateExpense(User $user, array $payload): array
    {
        $amount = round((float) ($payload['amount'] ?? 0), 2);
        if ($amount < 0.01 || $amount > 999999999.99) {
            throw new \InvalidArgumentException('المبلغ لازم يكون بين 0.01 و 999,999,999.99 ج.م.');
        }

        $expense = Expense::where('user_id', $user->id)->findOrFail((int) ($payload['expense_id'] ?? 0));
        $expense->update(['amount' => $amount]);

        return [
            'message' => "تم تعديل «{$expense->title}» إلى " . number_format($amount, 2) . ' ج.م.',
            'redirect_href' => '/money?tab=expenses',
            'redirect_label' => 'اعرض المصروف في الفلوس',
            'data' => $expense,
        ];
    }
}
