"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copilotApi, getUser, goalApi, summaryApi } from "@/lib/api";
import { formatDateArabic, formatNumber } from "@/lib/formatters";
import { DOMAIN_LIST, getDomainMeta, toLocalDateString } from "@/lib/vanta";
import {
  AppBar,
  Card,
  EmptyState,
  ErrorState,
  FormField,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  SegmentedControl,
  Sheet,
  Skeleton,
  Toast,
} from "@/components/ui";
import { TodayTasksCard } from "@/components/vanta/TodayTasksCard";
import { Bot, ChevronDown, ChevronUp, Plus, RefreshCw, Target, Trophy, Wrench } from "lucide-react";

export default function PlanPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"plan" | "progress">("plan");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [summary, setSummary] = useState<any>(null);
  const [goalsData, setGoalsData] = useState<any>(null);
  const [activeGoalDetail, setActiveGoalDetail] = useState<any>(null);
  const [rewardsData, setRewardsData] = useState<any>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [copilotDetail, setCopilotDetail] = useState<any>(null);
  const [syncingCopilot, setSyncingCopilot] = useState(false);

  // الأسبوع الجاي مطوي افتراضياً
  const [weekExpanded, setWeekExpanded] = useState(false);
  const [selectedDayTasks, setSelectedDayTasks] = useState<{ date: string; tasks: any[] } | null>(null);

  // شيت الهدف (التفاصيل + الأهداف القديمة)
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);

  // معالج الهدف في 3 خطوات
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizStep, setWizStep] = useState<1 | 2 | 3>(1);
  const [wizDomain, setWizDomain] = useState("content");
  const [wizTitle, setWizTitle] = useState("");
  const [wizTargetAmount, setWizTargetAmount] = useState("");
  const [wizTotalHours, setWizTotalHours] = useState(20);
  const [wizDailyMins, setWizDailyMins] = useState(45);
  const [wizEnableCopilot, setWizEnableCopilot] = useState(true);
  const [wizSource, setWizSource] = useState("");
  const [wizSaving, setWizSaving] = useState(false);
  const [wizError, setWizError] = useState("");

  // متجر المكافآت
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardXp, setRewardXp] = useState("100");
  const [addingReward, setAddingReward] = useState(false);

  const [toast, setToast] = useState("");
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadPlan = useCallback(
    async (isInitial = false) => {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      if (isInitial) setLoading(true);
      setError(false);

      try {
        const [sumRes, gRes, revRes, campRes] = await Promise.all([
          summaryApi.get(),
          goalApi.getDashboard(),
          goalApi.getWeeklyReview().catch(() => null),
          copilotApi.getCampaigns().catch(() => []),
        ]);
        setSummary(sumRes);
        setGoalsData(gRes);
        setRewardsData(revRes);
        setCampaigns(campRes || []);

        const firstActive = (gRes?.goals || []).find((g: any) => g.status === "active") || gRes?.goals?.[0];
        if (firstActive?.id) {
          const detail = await goalApi.getOne(firstActive.id).catch(() => null);
          setActiveGoalDetail(detail?.goal || null);
        } else {
          setActiveGoalDetail(null);
        }

        const firstCampId = campRes?.[0]?.campaign?.id;
        if (firstCampId) {
          const cDetail = await copilotApi.getCampaignDetail(firstCampId).catch(() => null);
          setCopilotDetail(cDetail);
        } else {
          setCopilotDetail(null);
        }
      } catch (e) {
        console.error(e);
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadPlan(true);
  }, [loadPlan]);

  // حساب معاينة الموعد النهائي
  const daysNeeded = Math.max(1, Math.ceil((wizTotalHours * 60) / Math.max(15, wizDailyMins)));
  const previewEndDate = new Date();
  previewEndDate.setDate(previewEndDate.getDate() + daysNeeded - 1);
  const previewDeadlineStr = toLocalDateString(previewEndDate);

  const handleOpenWizard = () => {
    setWizStep(1);
    setWizTitle("");
    setWizTargetAmount("");
    setWizError("");
    setWizardOpen(true);
  };

  const handleSaveWizard = async () => {
    if (!wizTitle.trim()) {
      setWizError("اكتب اسم الهدف");
      setWizStep(2);
      return;
    }
    setWizSaving(true);
    setWizError("");
    try {
      const createdGoal = await goalApi.create({
        title: wizTitle.trim(),
        domain: wizDomain,
        total_hours: wizTotalHours,
        daily_minutes: wizDailyMins,
        start_date: toLocalDateString(),
        deadline: previewDeadlineStr,
        target_amount: wizTargetAmount ? Number(wizTargetAmount) : null,
      });

      // تحديث الحالة فوراً من رد السيرفر بدون انتظار ريلود
      if (createdGoal) {
        setActiveGoalDetail(createdGoal);
        setGoalsData((prev: any) => ({
          ...(prev || {}),
          goals: [createdGoal, ...((prev?.goals || []).filter((g: any) => g.id !== createdGoal.id))],
        }));
        const todayStr = toLocalDateString();
        const createdTodayTasks = (createdGoal.tasks || []).filter(
          (t: any) => t.scheduled_date <= todayStr && t.status !== "completed"
        );
        setSummary((prev: any) => ({
          ...(prev || {}),
          active_goal: createdGoal,
          today_tasks: {
            completed: 0,
            total: createdTodayTasks.length,
            items: createdTodayTasks.slice(0, 5),
          },
        }));
      }

      const meta = getDomainMeta(wizDomain);
      if (meta.supportsCopilot && wizEnableCopilot) {
        try {
          await copilotApi.createCampaign({
            title: wizTitle.trim(),
            domain: wizDomain,
            objective: meta.defaultObjective || "savings",
            source_identifier: wizSource.trim() || undefined,
            target_gain: Number(meta.defaultGain || 100),
            duration_days: Math.max(7, daysNeeded),
          });
        } catch {
          // الهدف الرئيسي اتعمل بنجاح
        }
      }

      setWizardOpen(false);
      showToast("اتعملت خطتك الجديدة");
      loadPlan(false);
    } catch (err: any) {
      setWizError(err?.message || "تعذر إنشاء الهدف");
    } finally {
      setWizSaving(false);
    }
  };

  const handleAddReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardTitle.trim()) return;
    setAddingReward(true);
    try {
      await goalApi.createReward({
        title: rewardTitle.trim(),
        xp_required: Math.max(10, parseInt(rewardXp, 10) || 100),
      });
      setRewardTitle("");
      showToast("اتضافت المكافأة");
      loadPlan(false);
    } catch (err: any) {
      showToast(err?.message || "تعذر الإضافة");
    } finally {
      setAddingReward(false);
    }
  };

  const handleClaimReward = async (reward: any) => {
    try {
      await goalApi.claimReward(reward.id);
      showToast("استمتع بمكافأتك!");
      loadPlan(false);
    } catch (err: any) {
      showToast(err?.message || "نقاطك لسه مش كفاية");
    }
  };

  const handleSyncCopilot = async () => {
    if (!copilotDetail?.campaign?.id) return;
    setSyncingCopilot(true);
    try {
      const res = await copilotApi.syncCampaign(copilotDetail.campaign.id);
      setCopilotDetail(res.data);
      showToast("تم تحديث أرقام النمو");
    } catch (err: any) {
      showToast(err?.message || "تعذر المزامنة");
    } finally {
      setSyncingCopilot(false);
    }
  };

  const allGoals = goalsData?.goals || [];
  const activeGoal = activeGoalDetail || allGoals.find((g: any) => g.status === "active") || allGoals[0];
  const archivedGoals = allGoals.filter((g: any) => activeGoal && g.id !== activeGoal.id);

  // حساب الوتيرة والأرقام الموحدة مباشرة من السيرفر (مصدر واحد للحقيقة)
  const tasks = activeGoalDetail?.tasks || [];
  const completedTasks = tasks.filter((t: any) => t.status === "completed");
  const remainingTasks = tasks.filter((t: any) => t.status !== "completed");
  const doneCount = Number(activeGoal?.completed_tasks_count ?? completedTasks.length ?? 0);
  const totalCount = Number(activeGoal?.tasks_count ?? tasks.length ?? 0);
  const goalPct = Number(activeGoal?.completion_percentage ?? 0);

  const avgDoneMins =
    completedTasks.length > 0
      ? Math.round(
          completedTasks.reduce((s: number, t: any) => s + Number(t.duration_minutes || 10), 0) /
            completedTasks.length
        )
      : 10;

  const todayDate = new Date();
  todayDate.setHours(12, 0, 0, 0);
  const deadlineDate = activeGoal?.deadline ? new Date(activeGoal.deadline) : todayDate;
  const daysLeft = Math.max(1, Math.ceil((deadlineDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24)));
  const remainingTotalMins = remainingTasks.reduce(
    (s: number, t: any) => s + Number(t.duration_minutes || avgDoneMins),
    0
  );
  const requiredDailyMins = remainingTasks.length > 0 ? Math.max(10, Math.round(remainingTotalMins / daysLeft)) : 0;
  const currentPaceMins = avgDoneMins;
  const isBehindPace = requiredDailyMins > currentPaceMins;
  const paceComparePct = requiredDailyMins > 0 ? Math.min(100, Math.round((currentPaceMins / requiredDailyMins) * 100)) : 100;

  // المراحل من مهام الهدف
  const playbookSteps =
    goalsData?.playbooks?.[activeGoal?.domain]?.steps ||
    ["الأساسيات", "التنفيذ الأول", "التطبيق", "المراجعة", "الإنهاء"];

  const milestones = playbookSteps.slice(0, 5).map((stepName: string, idx: number, arr: string[]) => {
    const chunkSize = Math.max(1, Math.ceil(tasks.length / arr.length));
    const slice = tasks.slice(idx * chunkSize, (idx + 1) * chunkSize);
    const doneInSlice = slice.filter((t: any) => t.status === "completed").length;
    const statusLabel =
      slice.length > 0 && doneInSlice === slice.length
        ? "خلص"
        : doneInSlice > 0 || (idx === 0 && slice.length > 0)
          ? "جاري"
          : "جاي";
    return { name: stepName, status: statusLabel };
  });

  // الأسبوع الجاي (7 أيام قادمة)
  const next7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    const iso = toLocalDateString(d);
    const dayTasks = remainingTasks.filter((t: any) => t.scheduled_date === iso);
    return { date: iso, tasks: dayTasks };
  });

  const availableXp = rewardsData?.stats?.available_xp ?? goalsData?.stats?.available_xp ?? 0;
  const rewards = rewardsData?.rewards || [];

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar
        title="خطتي"
        action={
          <div className="flex items-center gap-3">
            <Link
              href="/review"
              className="min-h-[36px] px-2.5 rounded-[8px] border border-[#2A2A2A] text-[12px] font-semibold text-[#FFFFFF] flex items-center"
            >
              مراجعتي
            </Link>
            <Link
              href="/assistant"
              className="min-h-[36px] flex items-center text-[12px] font-bold text-[#C4FF00]"
            >
              المساعد
            </Link>
          </div>
        }
      />

      <Toast message={toast} />

      <div className="p-4 space-y-3">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[48px]" />
            <Skeleton className="h-[112px]" />
            <Skeleton className="h-[140px]" />
          </div>
        ) : error ? (
          <ErrorState onRetry={() => loadPlan(true)} />
        ) : (
          <>
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { value: "plan", label: "الخطة" },
                { value: "progress", label: "التقدّم" },
              ]}
            />

            {tab === "plan" ? (
              !activeGoal ? (
                <div className="space-y-2.5">
                  <EmptyState
                    icon={<Target className="w-8 h-8 stroke-[1.75]" />}
                    title="لسه مختارتش هدف"
                    description="اختار هدف واحد ونقسمهولك خطوات يومية واضحة"
                    actionLabel="اختار من 6 مجالات"
                    onAction={handleOpenWizard}
                  />
                  <SecondaryButton onClick={() => router.push("/assistant")}>
                    أو اعملي خطتي بالكلام مع المساعد
                  </SecondaryButton>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* 3. بطاقة الهدف */}
                  <Card onClick={() => setGoalSheetOpen(true)} className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-[15px] font-bold text-[#FFFFFF]">{activeGoal.title}</h2>
                      <span className="text-[11px] font-semibold text-[#9A9A9A] shrink-0">
                        {getDomainMeta(activeGoal.domain).label}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-[#9A9A9A] font-display tabular-nums">
                      توصل {formatDateArabic(activeGoal.deadline)} · فاضل <bdi>{daysLeft}</bdi> يوم
                    </p>
                    <ProgressBar percent={goalPct} />
                    <p className="text-[11px] font-semibold text-[#9A9A9A] font-display tabular-nums">
                      <bdi>{doneCount}</bdi> من <bdi>{totalCount}</bdi> مهمة · <bdi>{goalPct}%</bdi>
                    </p>
                  </Card>

                  {/* 4. مهام النهاردة (نفس مكوّن النهاردة حرفياً) */}
                  <TodayTasksCard
                    todayTasks={summary?.today_tasks || { completed: 0, total: 0, items: [] }}
                    hasActiveGoal={true}
                    onUpdated={() => loadPlan(false)}
                    onToast={showToast}
                  />

                  {/* 5. الوتيرة */}
                  <Card className="space-y-2">
                    <h3 className="text-[15px] font-bold text-[#FFFFFF]">الوتيرة</h3>
                    <p className="text-[13px] text-[#9A9A9A]">
                      محتاج <bdi className="text-[#FFFFFF] font-semibold">{requiredDailyMins}</bdi> دقيقة في اليوم
                      عشان توصل في الميعاد. إنت ماشي على{" "}
                      <bdi className="text-[#FFFFFF] font-semibold">{currentPaceMins}</bdi>.
                    </p>
                    <ProgressBar
                      percent={paceComparePct}
                      color={isBehindPace ? "#F99C00" : "#C4FF00"}
                    />
                  </Card>

                  {/* 6. المراحل */}
                  <Card className="space-y-2.5">
                    <h3 className="text-[15px] font-bold text-[#FFFFFF]">المراحل</h3>
                    <div className="space-y-2">
                      {milestones.map((m: any, i: number) => (
                        <div key={i} className="flex items-center justify-between text-[13px]">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-[999px] ${
                                m.status === "خلص"
                                  ? "bg-[#C4FF00]"
                                  : m.status === "جاري"
                                    ? "bg-[#9A9A9A]"
                                    : "border border-[#666666]"
                              }`}
                            />
                            <span className="text-[#FFFFFF]">{m.name}</span>
                          </div>
                          <span className="text-[11px] font-semibold text-[#9A9A9A]">{m.status}</span>
                        </div>
                      ))}
                    </div>
                  </Card>

                  {/* 7. الأسبوع الجاي (مطوي افتراضي) */}
                  <Card className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setWeekExpanded(!weekExpanded)}
                      className="w-full flex items-center justify-between text-right"
                    >
                      <span className="text-[15px] font-bold text-[#FFFFFF]">
                        الأسبوع الجاي · <bdi>{next7Days.reduce((s, d) => s + d.tasks.length, 0)}</bdi> مهام
                      </span>
                      {weekExpanded ? (
                        <ChevronUp className="w-5 h-5 text-[#9A9A9A]" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-[#9A9A9A]" />
                      )}
                    </button>

                    {weekExpanded && (
                      <div className="divide-y divide-[#2A2A2A] pt-2">
                        {next7Days.map((day) => (
                          <button
                            key={day.date}
                            type="button"
                            onClick={() => setSelectedDayTasks(day)}
                            className="w-full py-2.5 flex items-center justify-between text-[13px]"
                          >
                            <span className="text-[#FFFFFF]">{formatDateArabic(day.date)}</span>
                            <span className="text-[#9A9A9A] font-display tabular-nums">
                              {day.tasks.length === 0 ? "راحة" : `${day.tasks.length} مهام`}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </Card>

                  {/* 8. زر غيّر هدفي */}
                  <SecondaryButton onClick={handleOpenWizard}>غيّر هدفي</SecondaryButton>
                </div>
              )
            ) : (
              /* تبويب التقدّم: نفس أرقام الهدف الموحدة + المكافآت + الأدوات */
              <div className="space-y-3">
                {activeGoal && (
                  <Card className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-[15px] font-bold text-[#FFFFFF]">{activeGoal.title}</h2>
                      <span className="text-[11px] font-semibold text-[#9A9A9A] shrink-0">
                        {getDomainMeta(activeGoal.domain).label}
                      </span>
                    </div>
                    <ProgressBar percent={goalPct} />
                    <p className="text-[11px] font-semibold text-[#9A9A9A] font-display tabular-nums">
                      <bdi>{doneCount}</bdi> من <bdi>{totalCount}</bdi> مهمة · <bdi>{goalPct}%</bdi>
                    </p>
                  </Card>
                )}

                {/* نقاطي والمكافآت */}
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#C4FF00]" />
                      <h2 className="text-[15px] font-bold text-[#FFFFFF]">مكافآتك</h2>
                    </div>
                    <span className="text-[13px] font-bold text-[#C4FF00] font-display tabular-nums">
                      متاح: <bdi>{formatNumber(availableXp)}</bdi> XP
                    </span>
                  </div>

                  <form onSubmit={handleAddReward} className="flex gap-2">
                    <input
                      type="text"
                      value={rewardTitle}
                      onChange={(e) => setRewardTitle(e.target.value)}
                      placeholder="اكتب مكافأة لنفسك"
                      className="flex-1 h-[44px] px-3 rounded-[8px] bg-[#1D1D1D] border border-[#2A2A2A] text-[13px] text-[#FFFFFF] outline-none focus:border-[#C4FF00]"
                    />
                    <input
                      type="number"
                      min={10}
                      value={rewardXp}
                      onChange={(e) => setRewardXp(e.target.value)}
                      className="w-20 h-[44px] px-2 rounded-[8px] bg-[#1D1D1D] border border-[#2A2A2A] text-[13px] font-bold text-[#C4FF00] text-center outline-none"
                    />
                    <button
                      type="submit"
                      disabled={addingReward}
                      aria-label="إضافة مكافأة"
                      className="w-[44px] h-[44px] rounded-[8px] bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </form>

                  <div className="divide-y divide-[#2A2A2A]">
                    {rewards.length === 0 ? (
                      <p className="text-[13px] text-[#9A9A9A] py-2">أضف مكافأة تحفزك تكمل خطتك.</p>
                    ) : (
                      rewards.map((r: any) => {
                        const missingXp = Math.max(0, r.xp_required - availableXp);
                        const canClaim = !r.is_claimed && missingXp === 0;
                        return (
                          <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div>
                              <p className="text-[14px] font-semibold text-[#FFFFFF]">{r.title}</p>
                              <p className="text-[11px] text-[#9A9A9A]">
                                {r.is_claimed
                                  ? "اتصرفت"
                                  : missingXp > 0
                                    ? `ناقصك ${missingXp} نقطة`
                                    : `${r.xp_required} XP`}
                              </p>
                            </div>

                            {r.is_claimed ? (
                              <span className="text-[11px] font-semibold text-[#00BB7F]">مستلمة</span>
                            ) : (
                              <button
                                type="button"
                                disabled={!canClaim}
                                onClick={() => handleClaimReward(r)}
                                className={`min-h-[36px] px-3 rounded-[8px] text-[12px] font-bold ${
                                  canClaim
                                    ? "bg-[#C4FF00] text-[#050505]"
                                    : "bg-[#2A2A2A] text-[#666666] cursor-not-allowed"
                                }`}
                              >
                                استلم
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </Card>

                {/* مدير النمو وأدوات المجال */}
                <Card className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bot className="w-5 h-5 text-[#C4FF00]" />
                      <h2 className="text-[15px] font-bold text-[#FFFFFF]">مدير النمو وأدوات مجالك</h2>
                    </div>
                    {copilotDetail?.campaign && (
                      <button
                        type="button"
                        onClick={handleSyncCopilot}
                        disabled={syncingCopilot}
                        aria-label="مزامنة أرقام النمو"
                        className="w-[44px] h-[44px] flex items-center justify-center text-[#C4FF00]"
                      >
                        <RefreshCw className={`w-4 h-4 ${syncingCopilot ? "animate-spin" : ""}`} />
                      </button>
                    )}
                  </div>

                  {copilotDetail?.campaign && activeGoal ? (
                    <div className="space-y-1.5">
                      <p className="text-[13px] font-semibold text-[#FFFFFF]">
                        {activeGoal.title} ·{" "}
                        <span className="text-[#C4FF00] font-display tabular-nums">{goalPct}%</span>
                      </p>
                      <p className="text-[12px] text-[#9A9A9A] font-display tabular-nums">
                        أنجزت <bdi>{doneCount}</bdi> من <bdi>{totalCount}</bdi> مهمة في الخطة
                      </p>
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#9A9A9A]">
                      لما تختار هدفك وتفعل مدير النمو، متابعة الأرقام والأدوات بتظهر هنا.
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <Link
                      href="/goals/copilot"
                      className="min-h-[44px] px-2 rounded-[10px] border border-[#3A3A3A] hover:border-[#C4FF00]/60 text-[12px] font-bold text-[#FFFFFF] flex items-center justify-center gap-1 transition-colors"
                    >
                      <Bot className="w-3.5 h-3.5 text-[#C4FF00] shrink-0" />
                      <span>مدير النمو</span>
                    </Link>
                    <Link
                      href="/goals/studio?tab=intelligence"
                      className="min-h-[44px] px-2 rounded-[10px] bg-[#C4FF00]/12 border border-[#C4FF00]/40 text-[12px] font-bold text-[#C4FF00] flex items-center justify-center gap-1 transition-colors"
                    >
                      <span>ذكاء القناة</span>
                    </Link>
                    <Link
                      href="/goals/studio?tab=research"
                      className="min-h-[44px] px-2 rounded-[10px] border border-[#3A3A3A] hover:border-[#C4FF00]/60 text-[12px] font-bold text-[#FFFFFF] flex items-center justify-center gap-1 transition-colors"
                    >
                      <Wrench className="w-3.5 h-3.5 text-[#C4FF00] shrink-0" />
                      <span>الاستوديو</span>
                    </Link>
                  </div>
                </Card>
              </div>
            )}
          </>
        )}
      </div>

      {/* شيت تفاصيل الهدف والأهداف المؤرشفة */}
      <Sheet open={goalSheetOpen} onClose={() => setGoalSheetOpen(false)} title="تفاصيل الهدف">
        {activeGoal && (
          <div className="space-y-3">
            <p className="text-[15px] font-bold text-[#FFFFFF]">{activeGoal.title}</p>
            <p className="text-[13px] text-[#9A9A9A]">
              المجال: {getDomainMeta(activeGoal.domain).label} · الوصول {formatDateArabic(activeGoal.deadline)}
            </p>
            {archivedGoals.length > 0 && (
              <div className="pt-2 border-t border-[#2A2A2A] space-y-2">
                <p className="text-[12px] font-semibold text-[#9A9A9A]">الأهداف القديمة</p>
                {archivedGoals.map((g: any) => (
                  <div key={g.id} className="text-[13px] text-[#FFFFFF] flex justify-between">
                    <span className="truncate">{g.title}</span>
                    <span className="text-[#9A9A9A] shrink-0">{formatDateArabic(g.deadline)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Sheet>

      {/* شيت مهام يوم محدد من الأسبوع الجاي */}
      <Sheet
        open={Boolean(selectedDayTasks)}
        onClose={() => setSelectedDayTasks(null)}
        title={selectedDayTasks ? formatDateArabic(selectedDayTasks.date) : ""}
      >
        {selectedDayTasks?.tasks.length === 0 ? (
          <p className="text-[13px] text-[#9A9A9A]">مفيش مهام مجدولة في اليوم ده.</p>
        ) : (
          <div className="divide-y divide-[#2A2A2A]">
            {selectedDayTasks?.tasks.map((t: any) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#FFFFFF] truncate">{t.title}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await goalApi.postponeTask(t.id);
                    showToast("اتنقلت ليوم تاني");
                    setSelectedDayTasks(null);
                    loadPlan(false);
                  }}
                  className="text-[12px] font-semibold text-[#C4FF00] shrink-0"
                >
                  انقل لبكرة
                </button>
              </div>
            ))}
          </div>
        )}
      </Sheet>

      {/* معالج الهدف في 3 خطوات */}
      <Sheet open={wizardOpen} onClose={() => setWizardOpen(false)} title={`هدف جديد (${wizStep} من 3)`}>
        {activeGoal && wizStep === 1 && (
          <p className="text-[12px] text-[#F99C00]">
            تنبيه: هدفك الحالي ومهامه هيتنقلوا للأهداف القديمة، مش هيتحذفوا.
          </p>
        )}

        {wizStep === 1 && (
          <div className="space-y-3">
            <p className="text-[13px] text-[#9A9A9A]">اختار مجالك:</p>
            <div className="grid grid-cols-2 gap-2">
              {DOMAIN_LIST.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setWizDomain(d.id)}
                  className={`p-3 rounded-[12px] border text-right text-[13px] font-bold ${
                    wizDomain === d.id
                      ? "bg-[#1D1D1D] border-[#C4FF00] text-[#FFFFFF]"
                      : "bg-[#141414] border-[#2A2A2A] text-[#9A9A9A]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <PrimaryButton onClick={() => setWizStep(2)}>التالي</PrimaryButton>
          </div>
        )}

        {wizStep === 2 && (
          <div className="space-y-3">
            <FormField label="اسم الهدف" error={wizError}>
              <input
                type="text"
                value={wizTitle}
                onChange={(e) => {
                  setWizTitle(e.target.value);
                  setWizError("");
                }}
                placeholder={getDomainMeta(wizDomain).presetTitle}
                className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
              />
            </FormField>

            <FormField label="مبلغ مالي مستهدف (اختياري — ج.م)">
              <input
                type="text"
                inputMode="decimal"
                value={wizTargetAmount}
                onChange={(e) => {
                  if (e.target.value === "" || /^\d{0,8}(\.\d{0,2})?$/.test(e.target.value)) {
                    setWizTargetAmount(e.target.value);
                  }
                }}
                placeholder="20000"
                dir="ltr"
                className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] text-right outline-none"
              />
            </FormField>

            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton onClick={() => setWizStep(1)}>رجوع</SecondaryButton>
              <PrimaryButton
                onClick={() => {
                  if (!wizTitle.trim()) {
                    setWizError("اكتب اسم الهدف");
                    return;
                  }
                  setWizStep(3);
                }}
              >
                التالي
              </PrimaryButton>
            </div>
          </div>
        )}

        {wizStep === 3 && (
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="text-[#9A9A9A]">إجمالي الساعات</span>
                <span className="font-bold text-[#FFFFFF]">{wizTotalHours} ساعة</span>
              </div>
              <input
                type="range"
                min={2}
                max={120}
                value={wizTotalHours}
                onChange={(e) => setWizTotalHours(Number(e.target.value))}
                className="w-full accent-[#C4FF00]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[12px] mb-1">
                <span className="text-[#9A9A9A]">التزامك اليومي</span>
                <span className="font-bold text-[#C4FF00]">{wizDailyMins} دقيقة</span>
              </div>
              <input
                type="range"
                min={15}
                max={180}
                step={15}
                value={wizDailyMins}
                onChange={(e) => setWizDailyMins(Number(e.target.value))}
                className="w-full accent-[#C4FF00]"
              />
            </div>

            {getDomainMeta(wizDomain).supportsCopilot && (
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between text-[12px] text-[#FFFFFF]">
                  <span>تفعيل مدير النمو الذكي مع الهدف</span>
                  <input
                    type="checkbox"
                    checked={wizEnableCopilot}
                    onChange={(e) => setWizEnableCopilot(e.target.checked)}
                    className="accent-[#C4FF00] w-4 h-4"
                  />
                </label>
                {wizEnableCopilot && (
                  <FormField label="مصدر التتبع (اختياري)">
                    <input
                      type="text"
                      value={wizSource}
                      onChange={(e) => setWizSource(e.target.value)}
                      placeholder={getDomainMeta(wizDomain).sourcePlaceholder}
                      className="w-full h-[44px] px-3 bg-transparent text-[13px] text-[#FFFFFF] outline-none"
                    />
                  </FormField>
                )}
              </div>
            )}

            <Card className="bg-[#141414] border-[#2A2A2A] py-3">
              <p className="text-[12px] text-[#9A9A9A]">معاينة الخطة</p>
              <p className="text-[14px] font-bold text-[#C4FF00] mt-0.5">
                هتخلص في {formatDateArabic(previewDeadlineStr)} ({daysNeeded} مهمة يومية)
              </p>
            </Card>

            <div className="grid grid-cols-2 gap-2">
              <SecondaryButton onClick={() => setWizStep(2)}>رجوع</SecondaryButton>
              <PrimaryButton loading={wizSaving} onClick={handleSaveWizard}>
                احفظ الخطة
              </PrimaryButton>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
