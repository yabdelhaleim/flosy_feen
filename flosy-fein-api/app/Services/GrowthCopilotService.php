<?php

namespace App\Services;

use App\Models\Goal;
use App\Models\GoalTask;
use App\Models\GrowthCampaign;
use App\Models\GrowthSnapshot;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class GrowthCopilotService
{
    public function __construct(
        protected ContentStudioService $studioService,
        protected DashboardService $dashboardService
    ) {
    }

    /**
     * إنشاء حملة نمو موحدة + سحب اللقطة الأولى للأرقام
     */
    public function createCampaign(User $user, array $data): GrowthCampaign
    {
        return DB::transaction(function () use ($user, $data) {
            $duration = max(7, min(365, (int) ($data['duration_days'] ?? 30)));
            $start = Carbon::today();
            $end = $start->copy()->addDays($duration - 1);

            $campaign = GrowthCampaign::create([
                'user_id' => $user->id,
                'title' => $data['title'],
                'domain' => $data['domain'],
                'objective' => $data['objective'],
                'source_identifier' => $data['source_identifier'] ?? null,
                'competitor_sources' => $data['competitor_sources'] ?? [],
                'baseline_value' => (float) ($data['baseline_value'] ?? 0),
                'current_value' => (float) ($data['baseline_value'] ?? 0),
                'target_gain' => (float) $data['target_gain'],
                'duration_days' => $duration,
                'start_date' => $start->toDateString(),
                'end_date' => $end->toDateString(),
                'status' => 'active',
            ]);

            $this->syncCampaign($user, $campaign, null, true);

            return $campaign->fresh('snapshots');
        });
    }

    /**
     * مزامنة الأرقام الحية من المحوّل المناسب للمجال (YouTube / GitHub / VANTA / Manual)
     */
    public function syncCampaign(
        User $user,
        GrowthCampaign $campaign,
        ?float $manualValue = null,
        bool $isInitial = false
    ): array {
        $adapterData = $this->runDomainAdapter($user, $campaign, $manualValue);
        $newMetricValue = $adapterData['metric_value'];

        if ($isInitial && $campaign->baseline_value == 0 && $newMetricValue > 0) {
            $campaign->baseline_value = $newMetricValue;
        }

        $previousSnapshot = $campaign->snapshots()
            ->where('snapshot_date', '<', Carbon::today()->toDateString())
            ->orderBy('snapshot_date', 'desc')
            ->first();

        $prevVal = $previousSnapshot ? $previousSnapshot->metric_value : $campaign->baseline_value;
        $dailyDelta = round($newMetricValue - $prevVal, 2);

        $campaign->current_value = $newMetricValue;
        $campaign->last_synced_at = Carbon::now();

        $pace = $this->computePaceMetrics($campaign);
        if ($pace['progress_pct'] >= 100) {
            $campaign->status = 'completed';
        }
        $campaign->save();

        $coach = $this->buildProactiveCoach($campaign, $pace, $adapterData);

        GrowthSnapshot::updateOrCreate(
            [
                'campaign_id' => $campaign->id,
                'snapshot_date' => Carbon::today()->toDateString(),
            ],
            [
                'metric_value' => $newMetricValue,
                'daily_delta' => $dailyDelta,
                'secondary_metrics' => $adapterData['secondary'] ?? [],
                'coach_note' => $coach['headline'],
            ]
        );

        return [
            'campaign' => $campaign->fresh('snapshots'),
            'pace' => $pace,
            'coach' => $coach,
            'insights' => $adapterData['insights'] ?? [],
        ];
    }

    /**
     * لوحة تفاصيل الـ Co-Pilot الكاملة
     */
    public function getCampaignDashboard(User $user, GrowthCampaign $campaign): array
    {
        $pace = $this->computePaceMetrics($campaign);
        $latestSnapshot = $campaign->snapshots()->orderBy('snapshot_date', 'desc')->first();

        // لو آخر مزامنة عدّى عليها أكتر من 12 ساعة، نحدّث تلقائياً للمجالات المربوطة بـ API
        if (
            in_array($campaign->domain, ['content', 'coding']) &&
            $campaign->source_identifier &&
            (!$campaign->last_synced_at || $campaign->last_synced_at->lt(Carbon::now()->subHours(12)))
        ) {
            try {
                return $this->syncCampaign($user, $campaign);
            } catch (\Throwable) {
            }
        }

        $adapterData = [
            'metric_value' => $campaign->current_value,
            'secondary' => $latestSnapshot?->secondary_metrics ?? [],
            'insights' => [],
        ];

        if ($campaign->domain === 'content' && $campaign->source_identifier) {
            try {
                $adapterData = $this->runContentAdapter($user, $campaign);
            } catch (\Throwable) {
            }
        }

        $coach = $this->buildProactiveCoach($campaign, $pace, $adapterData);

        return [
            'campaign' => $campaign->load('snapshots'),
            'pace' => $pace,
            'coach' => $coach,
            'insights' => $adapterData['insights'] ?? [],
        ];
    }

    /**
     * 1. القلب الموحد: حساب الوتيرة اليومية (Pace Engine)
     */
    public function computePaceMetrics(GrowthCampaign $campaign): array
    {
        $start = Carbon::parse($campaign->start_date)->startOfDay();
        $end = Carbon::parse($campaign->end_date)->startOfDay();
        $today = Carbon::today();

        $totalDays = max(1, $campaign->duration_days);
        $daysElapsed = max(1, min($totalDays, $start->diffInDays($today) + 1));
        $daysRemaining = max(0, $today->diffInDays($end, false));

        $gained = max(0, round($campaign->current_value - $campaign->baseline_value, 2));
        $target = max(1, $campaign->target_gain);
        $remainingGain = max(0, round($target - $gained, 2));

        $progressPct = min(100, (int) round(($gained / $target) * 100));
        $expectedPct = min(100, (int) round(($daysElapsed / $totalDays) * 100));

        $currentDailyRate = round($gained / $daysElapsed, 1);
        $requiredDailyRate = $daysRemaining > 0
            ? round($remainingGain / $daysRemaining, 1)
            : $remainingGain;

        $statusBadge = 'on_track';
        if ($progressPct >= 100) {
            $statusBadge = 'completed';
        } elseif ($progressPct >= $expectedPct + 5) {
            $statusBadge = 'ahead';
        } elseif ($progressPct + 10 < $expectedPct) {
            $statusBadge = 'behind';
        }

        return [
            'baseline' => $campaign->baseline_value,
            'current' => $campaign->current_value,
            'gained' => $gained,
            'target_gain' => $target,
            'remaining_gain' => $remainingGain,
            'progress_pct' => $progressPct,
            'expected_pct' => $expectedPct,
            'days_elapsed' => $daysElapsed,
            'days_remaining' => $daysRemaining,
            'current_daily_rate' => $currentDailyRate,
            'required_daily_rate' => $requiredDailyRate,
            'status_badge' => $statusBadge,
        ];
    }

    /**
     * 2. محول المجالات الموحد (Domain Adapter Router)
     */
    private function runDomainAdapter(User $user, GrowthCampaign $campaign, ?float $manualValue): array
    {
        if ($manualValue !== null) {
            return [
                'metric_value' => $manualValue,
                'secondary' => ['source' => 'manual_update'],
                'insights' => [],
            ];
        }

        return match ($campaign->domain) {
            'content' => $this->runContentAdapter($user, $campaign),
            'coding' => $this->runCodingAdapter($campaign),
            'business', 'finance' => $this->runFinancialAdapter($user, $campaign),
            default => [
                'metric_value' => $campaign->current_value,
                'secondary' => ['source' => 'manual'],
                'insights' => [],
            ],
        };
    }

    /**
     * محوّل صناعة المحتوى (YouTube API / RSS + 48h Rescue + DNA + Competitor Gap)
     */
    private function runContentAdapter(User $user, GrowthCampaign $campaign): array
    {
        if (empty($campaign->source_identifier)) {
            return ['metric_value' => $campaign->current_value, 'secondary' => [], 'insights' => []];
        }

        $channelData = $this->studioService->analyzeChannel($user, $campaign->source_identifier);
        $ch = $channelData['channel'] ?? [];
        $videos = $channelData['videos'] ?? [];

        $metricValue = match ($campaign->objective) {
            'views' => (float) ($ch['total_views'] ?? $ch['avg_recent_views'] ?? $campaign->current_value),
            'engagement' => (float) round(collect($videos)->avg('engagement_rate') ?? 0, 2),
            default => (float) ($ch['subscribers'] ?? $ch['avg_recent_views'] ?? $campaign->current_value),
        };

        // 1. طبيب الـ 48 ساعة على آخر فيديو
        $latestRescue = $this->inspectLatestVideo($videos, (int) ($ch['avg_recent_views'] ?? 0));

        // 2. بصمة القناة (أقوى الكلمات والمواضيع في قناتك)
        $dna = $this->analyzeChannelDNA($videos);

        // 3. رادار فجوة المنافسين
        $gaps = $this->findCompetitorGaps($user, $videos, $campaign->competitor_sources ?? []);

        return [
            'metric_value' => $metricValue,
            'secondary' => [
                'subscribers' => $ch['subscribers'] ?? null,
                'total_views' => $ch['total_views'] ?? null,
                'avg_recent_views' => $ch['avg_recent_views'] ?? 0,
                'channel_title' => $ch['title'] ?? '',
            ],
            'insights' => [
                'channel' => $ch,
                'latest_video_check' => $latestRescue,
                'dna' => $dna,
                'competitor_gaps' => $gaps,
            ],
        ];
    }

    /**
     * محوّل البرمجة (GitHub Public API مجاني 100% بدون مفتاح)
     */
    private function runCodingAdapter(GrowthCampaign $campaign): array
    {
        $username = trim((string) $campaign->source_identifier);
        if (!preg_match('/^[a-zA-Z0-9-]{1,39}$/', $username)) {
            return ['metric_value' => $campaign->current_value, 'secondary' => [], 'insights' => []];
        }

        $cacheKey = 'gh_events_' . strtolower($username);
        $events = Cache::remember($cacheKey, 900, function () use ($username) {
            try {
                $res = Http::timeout(6)
                    ->withHeaders(['User-Agent' => 'VANTA-CoPilot/1.0'])
                    ->get("https://api.github.com/users/{$username}/events/public?per_page=30");
                return $res->successful() ? ($res->json() ?? []) : [];
            } catch (\Throwable) {
                return [];
            }
        });

        $start = Carbon::parse($campaign->start_date)->startOfDay();
        $pushCommits = 0;
        $repos = [];

        foreach ($events as $ev) {
            $created = Carbon::parse($ev['created_at'] ?? Carbon::now());
            if ($created->gte($start) && ($ev['type'] ?? '') === 'PushEvent') {
                $pushCommits += count($ev['payload']['commits'] ?? [1]);
                if (!empty($ev['repo']['name'])) {
                    $repos[] = $ev['repo']['name'];
                }
            }
        }

        return [
            'metric_value' => (float) max($campaign->current_value, $campaign->baseline_value + $pushCommits),
            'secondary' => [
                'github_user' => $username,
                'recent_commits' => $pushCommits,
                'active_repos' => array_values(array_unique($repos)),
            ],
            'insights' => [
                'github_summary' => [
                    'username' => $username,
                    'commits_since_start' => $pushCommits,
                    'active_repos' => array_slice(array_values(array_unique($repos)), 0, 4),
                ],
            ],
        ];
    }

    /**
     * محوّل البيزنس والمالية (مرتبط بمحفظة VANTA)
     */
    private function runFinancialAdapter(User $user, GrowthCampaign $campaign): array
    {
        $summary = $this->dashboardService->getSummary($user);
        $surplus = (float) ($summary['remaining']['both'] ?? 0);
        $expenses = (float) ($summary['expenses']['total'] ?? 0);

        $val = $campaign->domain === 'finance'
            ? max($campaign->current_value, $surplus)
            : $campaign->current_value;

        return [
            'metric_value' => $val,
            'secondary' => [
                'monthly_surplus' => $surplus,
                'monthly_expenses' => $expenses,
            ],
            'insights' => [
                'financial_summary' => [
                    'monthly_surplus' => $surplus,
                    'monthly_expenses' => $expenses,
                ],
            ],
        ];
    }

    /**
     * طبيب الـ 48 ساعة للفيديو الأخير
     */
    private function inspectLatestVideo(array $videos, int $avgViews): ?array
    {
        if (empty($videos) || $avgViews <= 0) {
            return null;
        }
        $latest = $videos[0];
        $views = (int) ($latest['views'] ?? 0);
        $ratio = round($views / max(1, $avgViews), 2);

        if ($ratio >= 1.4) {
            return [
                'status' => 'double_down',
                'title' => $latest['title'],
                'ratio' => $ratio,
                'message' => "فيديو «{$latest['title']}» ضارب ({$ratio}x متوسطك)! اعمل منه جزء تاني أو Short خلال 48 ساعة لركوب الموجة 🔥",
                'suggested_action' => "جزء تاني / Short من: {$latest['title']}",
            ];
        }

        if ($ratio < 0.65) {
            $ideas = $this->studioService->scoreTitle($latest['title']);
            return [
                'status' => 'rescue',
                'title' => $latest['title'],
                'ratio' => $ratio,
                'message' => "آخر فيديو «{$latest['title']}» أقل من متوسطك ({$ratio}x) — جرّب تغيير العنوان أو الصورة المصغرة الآن! (تقييم العنوان الحالي: {$ideas['score']}/99)",
                'suggested_action' => "تحديث عنوان وصورة: {$latest['title']}",
            ];
        }

        return [
            'status' => 'healthy',
            'title' => $latest['title'],
            'ratio' => $ratio,
            'message' => "أداء آخر فيديو «{$latest['title']}» مستقر ({$ratio}x من متوسط القناة).",
            'suggested_action' => null,
        ];
    }

    /**
     * تحليل بصمة القناة (أقوى المواضيع وأفضل وقت نشر)
     */
    private function analyzeChannelDNA(array $videos): array
    {
        if (empty($videos)) {
            return ['top_keywords' => [], 'best_day' => null];
        }

        $topVideos = collect($videos)->sortByDesc('views')->take(5)->values()->all();
        $keywords = [];
        $stopwords = ['في', 'من', 'على', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'و', 'أو', 'ما', 'لا', 'the', 'and', 'for', 'to', 'in'];

        foreach ($topVideos as $v) {
            foreach (preg_split('/[\s\-\|\:\!\؟\?\/,]+/u', mb_strtolower($v['title'] ?? '')) ?: [] as $w) {
                $w = trim($w);
                if (mb_strlen($w) >= 3 && !in_array($w, $stopwords)) {
                    $keywords[$w] = ($keywords[$w] ?? 0) + 1;
                }
            }
        }
        arsort($keywords);

        $daysCount = [];
        foreach ($topVideos as $v) {
            if (!empty($v['published_at'])) {
                $dayName = Carbon::parse($v['published_at'])->locale('ar')->dayName;
                $daysCount[$dayName] = ($daysCount[$dayName] ?? 0) + 1;
            }
        }
        arsort($daysCount);

        return [
            'top_keywords' => array_slice(array_keys($keywords), 0, 5),
            'best_day' => array_key_first($daysCount),
            'top_video' => $topVideos[0]['title'] ?? null,
        ];
    }

    /**
     * رادار فجوة المنافسين (مواضيع نجحت عند المنافس ولم تغطها بعد)
     */
    private function findCompetitorGaps(User $user, array $myVideos, array $competitors): array
    {
        if (empty($competitors)) {
            return [];
        }

        $myText = mb_strtolower(implode(' ', array_column($myVideos, 'title')));
        $gaps = [];

        foreach (array_slice($competitors, 0, 2) as $comp) {
            try {
                $compData = $this->studioService->analyzeChannel($user, trim((string) $comp));
                $avg = max(100, (int) ($compData['channel']['avg_recent_views'] ?? 100));
                foreach ($compData['videos'] ?? [] as $v) {
                    if (($v['views'] ?? 0) >= $avg * 1.2) {
                        $words = preg_split('/\s+/u', mb_strtolower($v['title'] ?? '')) ?: [];
                        $overlap = 0;
                        foreach ($words as $w) {
                            if (mb_strlen($w) >= 4 && str_contains($myText, $w)) {
                                $overlap++;
                            }
                        }
                        if ($overlap <= 1) {
                            $gaps[] = [
                                'competitor' => $compData['channel']['title'] ?? $comp,
                                'title' => $v['title'],
                                'views' => $v['views'] ?? 0,
                                'url' => $v['url'] ?? '',
                            ];
                        }
                    }
                }
            } catch (\Throwable) {
            }
        }

        return array_slice($gaps, 0, 3);
    }

    /**
     * 3. المدرب الاستباقي الموحد: يحوّل الأرقام لقرار يومي واضح
     */
    private function buildProactiveCoach(GrowthCampaign $campaign, array $pace, array $adapterData): array
    {
        $headline = '';
        $actionTitle = '';
        $actionHook = '';
        $priorityFocus = '';

        $insights = $adapterData['insights'] ?? [];

        if ($pace['status_badge'] === 'completed') {
            $headline = "مبروك! حققت التارجت بالكامل ({$pace['gained']} / {$pace['target_gain']}) 🏆";
            $priorityFocus = 'ضع تارجت أكبر للمرحلة القادمة للحفاظ على الزخم.';
        } elseif ($pace['status_badge'] === 'behind') {
            $headline = "محتاجين نسرّع الوتيرة ⚡: معدلك {$pace['current_daily_rate']}/يوم والمطلوب {$pace['required_daily_rate']}/يوم.";
        } elseif ($pace['status_badge'] === 'ahead') {
            $headline = "أداء استثنائي! أنت سابق الخطة بـ {$pace['progress_pct']}% مقابل {$pace['expected_pct']}% متوقع 🚀";
        } else {
            $headline = "أنت على المسار الصحيح ✅ ({$pace['gained']} من {$pace['target_gain']} — فاضل {$pace['days_remaining']} يوم).";
        }

        if ($campaign->domain === 'content') {
            $dna = $insights['dna'] ?? [];
            $gaps = $insights['competitor_gaps'] ?? [];
            $rescue = $insights['latest_video_check'] ?? null;

            $topTopic = $dna['top_keywords'][0] ?? $campaign->title;
            if (!empty($gaps)) {
                $gapTitle = $gaps[0]['title'];
                $priorityFocus = "المنافسين حققوا مشاهدات عالية في «{$gapTitle}» وأنت لسه مغطيتوش.";
                $actionTitle = "نسخة مطورة من: {$gapTitle}";
                $actionHook = "الكل بيتكلم عن الموضوع ده بس محدش شرح النقطة العملية اللي هتشوفها دلوقتي...";
            } elseif ($rescue && ($rescue['status'] ?? '') === 'double_down') {
                $priorityFocus = $rescue['message'];
                $actionTitle = $rescue['suggested_action'];
                $actionHook = "بعد التفاعل الكبير على الفيديو اللي فات، دي أهم خطوة مكملة لازم تعرفها...";
            } else {
                $priorityFocus = $campaign->objective === 'subscribers'
                    ? "لجلب مشتركين جدد: ركز على مواضيع «{$topTopic}» بصيغة Short + فيديو حل مشكلة واضح."
                    : "لزيادة المشاهدات: استثمر في أقوى كلمة عندك «{$topTopic}» مع عنوان برقم واضح.";
                $actionTitle = "فيديو مركز عن «{$topTopic}» — 3 أسرار عملية";
                $actionHook = "لو مهتم بـ {$topTopic}، الـ 3 خطوات دول هيوفروا عليك شهور من التجربة...";
            }
        } elseif ($campaign->domain === 'coding') {
            $priorityFocus = $pace['status_badge'] === 'behind'
                ? 'ركّز النهاردة على Commit صغير ومحدد (25 دقيقة) عشان تكسر التوقف.'
                : 'استمر في بناء ميزة يومية واحدة ورفعها على GitHub.';
            $actionTitle = "تطوير ورفع تحديث اليوم لـ {$campaign->title}";
            $actionHook = 'افتح المحرر لمدة 25 دقيقة، اكتب ميزة صغيرة، واعمل Push.';
        } elseif (in_array($campaign->domain, ['business', 'finance'])) {
            $surplus = $insights['financial_summary']['monthly_surplus'] ?? 0;
            $priorityFocus = $surplus > 0
                ? "فائض ميزانيتك الحالي {$surplus} ج.م — وجه جزء منه مباشرة لتسريع هدفك."
                : 'راجع مصروفات اليوم وحول أي وفر بسيط لحصالة الهدف.';
            $actionTitle = "مراجعة التدفق المالي وتنفيذ خطوة نمو لـ {$campaign->title}";
            $actionHook = 'خصص 20 دقيقة لمتابعة عميل أو خفض مصروف غير أساسي.';
        } else {
            $priorityFocus = 'ذاكر درس واحد اليوم واستخدم أداة التلخيص + التكرار المتباعد عشان متنساش.';
            $actionTitle = "جلسة تركيز ومذاكرة لـ {$campaign->title}";
            $actionHook = 'لخّص أهم 5 نقط وجدول مراجعتها بعد 3 و 7 و 21 يوم.';
        }

        return [
            'headline' => $headline,
            'priority_focus' => $priorityFocus,
            'daily_action' => [
                'title' => $actionTitle,
                'hook' => $actionHook,
            ],
        ];
    }

    public function convertActionToGoal(User $user, GrowthCampaign $campaign, string $actionTitle): Goal
    {
        return DB::transaction(function () use ($user, $campaign, $actionTitle) {
            $goal = Goal::create([
                'user_id' => $user->id,
                'title' => mb_substr($actionTitle, 0, 200),
                'domain' => $campaign->domain,
                'total_hours' => 1,
                'daily_minutes' => 30,
                'start_date' => Carbon::today()->toDateString(),
                'deadline' => Carbon::tomorrow()->toDateString(),
                'status' => 'active',
            ]);

            GoalTask::create([
                'goal_id' => $goal->id,
                'user_id' => $user->id,
                'title' => "مهمة Co-Pilot اليوم: {$actionTitle}",
                'duration_minutes' => 30,
                'scheduled_date' => Carbon::today()->toDateString(),
                'status' => 'pending',
                'xp_earned' => 25,
            ]);

            return $goal->load('tasks');
        });
    }
}
