"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getUser, goalApi, summaryApi } from "@/lib/api";
import { formatDateArabic, formatNumber } from "@/lib/formatters";
import { getDomainMeta, toLocalDateString } from "@/lib/vanta";
import {
  AppBar,
  EmptyState,
  ErrorState,
  PrimaryButton,
  ProgressBar,
  RingGauge,
  SecondaryButton,
  Sheet,
  Skeleton,
  Toast,
} from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { TodayTasksCard } from "@/components/vanta/TodayTasksCard";
import { StudyToolsCard } from "@/components/vanta/plan/StudyToolsCard";
import { BarChart2, ChevronDown, ChevronLeft, ChevronUp, Plus, Target, Trophy } from "lucide-react";

export default function PlanPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [summary, setSummary] = useState<any>(null);
  const [goalsData, setGoalsData] = useState<any>(null);
  const [activeGoalDetail, setActiveGoalDetail] = useState<any>(null);
  const [rewardsData, setRewardsData] = useState<any>(null);

  const [weekExpanded, setWeekExpanded] = useState(false);
  const [selectedDayTasks, setSelectedDayTasks] = useState<{ date: string; tasks: any[] } | null>(null);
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
        const [sumRes, gRes, revRes] = await Promise.all([
          summaryApi.get(),
          goalApi.getDashboard(),
          goalApi.getWeeklyReview().catch(() => null),
        ]);
        setSummary(sumRes);
        setGoalsData(gRes);
        setRewardsData(revRes);

        const firstActive =
          (gRes?.goals || []).find((g: any) => g.status === "active") || gRes?.goals?.[0];
        if (firstActive?.id) {
          const detail = await goalApi.getOne(firstActive.id).catch(() => null);
          setActiveGoalDetail(detail?.goal || null);
        } else {
          setActiveGoalDetail(null);
        }
      } catch {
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

  const handleClaimReward = async (r: any) => {
    try {
      await goalApi.claimReward(r.id);
      showToast(`مبروك! استلمت «${r.title}»`);
      loadPlan(false);
    } catch (err: any) {
      showToast(err?.message || "لسه محتاج نقط أكتر");
    }
  };

  const allGoals = goalsData?.goals || [];
  const activeGoal = allGoals.find((g: any) => g.status === "active") || allGoals[0] || null;
  const hasStudyGoal = allGoals.some((g: any) => g.domain === "study");

  const tasks = activeGoalDetail?.tasks || [];
  const doneCount = Number(activeGoal?.completed_tasks_count ?? tasks.filter((t: any) => t.status === "completed").length ?? 0);
  const totalCount = Number(activeGoal?.tasks_count ?? tasks.length ?? 0);
  const goalPct = Number(activeGoal?.completion_percentage ?? (totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0));
  const remainingTasks = tasks.filter((t: any) => t.status !== "completed");

  const next7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    const iso = toLocalDateString(d);
    return { date: iso, tasks: remainingTasks.filter((t: any) => t.scheduled_date === iso) };
  });

  const availablePoints = rewardsData?.stats?.available_xp ?? goalsData?.stats?.available_xp ?? 0;
  const rewards = rewardsData?.rewards || [];

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar
        title="أهدافي"
        subtitle="خطة يومية واضحة ومكافآت"
        action={
          <Link
            href="/plan/new"
            className="min-h-[44px] px-3.5 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center gap-1"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>جديد</span>
          </Link>
        }
      />
      <Toast message={toast} />

      <div className="px-4 pt-3 space-y-3.5">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[158px] rounded-[22px]" />
            <Skeleton className="h-[120px] rounded-[22px]" />
            <Skeleton className="h-[88px] rounded-[22px]" />
          </div>
        ) : error ? (
          <ErrorState onRetry={() => loadPlan(true)} />
        ) : (
          <>
            {!activeGoal ? (
              <EmptyState
                icon={<Target className="w-9 h-9 text-[#C4FF00]" />}
                title="لسه معندكش هدف"
                description="اختار هدف واحد وهنقسمه لك لخطوات بسيطة يومياً."
                actionLabel="اعمل أول هدف"
                onAction={() => router.push("/plan/new")}
              />
            ) : (
              <>
                {/* بطاقة الهدف الحالي — تضغط عليها لفتح /goals/[id] (كل المميزات المخفية سابقاً) */}
                <Link
                  href={`/goals/${activeGoal.id}`}
                  className="block vanta-bento-tile bg-[#141414] animate-rise"
                >
                  <div className="bg-[#C4FF00] text-[#050505] px-4 pt-4 pb-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <span className="text-[12px] font-bold text-[#050505]/75 block">
                        {getDomainMeta(activeGoal.domain).label}
                      </span>
                      <h2 className="text-[19px] font-bold leading-snug truncate">
                        {activeGoal.title}
                      </h2>
                    </div>
                    <RingGauge
                      value={goalPct}
                      max={100}
                      size={56}
                      strokeWidth={5}
                      color="#050505"
                      label={`${goalPct}%`}
                    />
                  </div>
                  <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={18} parallax />
                  <div className="p-4 pt-1 flex items-center justify-between gap-2 text-[13px] font-semibold">
                    <span className="text-[#9A9A9A]">
                      {doneCount} من {totalCount} مهمة · {formatDateArabic(activeGoal.deadline)}
                    </span>
                    <span className="text-[#C4FF00] inline-flex items-center gap-0.5 shrink-0">
                      <span>التفاصيل</span>
                      <ChevronLeft className="w-4 h-4" />
                    </span>
                  </div>
                </Link>

                {/* مهام النهاردة */}
                <TodayTasksCard
                  todayTasks={summary?.today_tasks || { completed: 0, total: 0, items: [] }}
                  hasActiveGoal={true}
                  activeDomain={activeGoal?.domain}
                  onUpdated={() => loadPlan(false)}
                  onToast={showToast}
                />

                {/* الأسبوع القادم مطوي عند الطلب */}
                <section className="vanta-tonal-card p-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => setWeekExpanded(!weekExpanded)}
                    className="w-full min-h-[44px] flex items-center justify-between text-right"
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
                    <div className="divide-y divide-[#2A2A2A]/70 pt-1">
                      {next7Days.map((day) => (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => setSelectedDayTasks(day)}
                          className="w-full min-h-[44px] py-2 flex items-center justify-between text-[14px]"
                        >
                          <span className="text-[#FFFFFF]">{formatDateArabic(day.date)}</span>
                          <span className="text-[#9A9A9A] font-display">
                            {day.tasks.length === 0 ? "راحة" : `${day.tasks.length} مهام`}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {/* كارت واضح لمراجعة الأسبوع */}
            <Link
              href="/review"
              className="block vanta-bento-tile bg-[#1D1D1D] px-4 py-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-[12px] bg-[#141414] text-[#C4FF00] flex items-center justify-center shrink-0">
                  <BarChart2 className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-[16px] font-bold text-[#FFFFFF]">مراجعة الأسبوع</h3>
                  <p className="text-[12px] text-[#9A9A9A] truncate">
                    ملخص مهامك وصرفك وإيه اللي تحسّنه
                  </p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-[#C4FF00] shrink-0" />
            </Link>

            {/* المكافآت والنقاط (بدل XP) */}
            <section className="vanta-bento-tile bg-[#141414]">
              <div className="bg-[#1D1D1D] px-4 py-3 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
                  <Trophy className="w-5 h-5 text-[#C4FF00]" />
                  <span>مكافآتك</span>
                </span>
                <span className="text-[13px] font-bold text-[#C4FF00] font-display">
                  معاك {formatNumber(availablePoints)} نقطة
                </span>
              </div>
              <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={12} />
              <div className="p-4 pt-1 space-y-3">
                <form onSubmit={handleAddReward} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={rewardTitle}
                    onChange={(e) => setRewardTitle(e.target.value)}
                    placeholder="اكتب مكافأة لنفسك..."
                    className="clean-input flex-1 min-h-[44px] px-3 text-[14px]"
                  />
                  <input
                    type="number"
                    min={10}
                    value={rewardXp}
                    onChange={(e) => setRewardXp(e.target.value)}
                    aria-label="النقاط المطلوبة"
                    className="clean-input w-[72px] min-h-[44px] px-2 text-center text-[14px] font-bold text-[#C4FF00]"
                  />
                  <button
                    type="submit"
                    disabled={addingReward}
                    aria-label="إضافة مكافأة"
                    className="w-[44px] h-[44px] rounded-full bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </form>

                {rewards.length === 0 ? (
                  <p className="text-[13px] text-[#9A9A9A]">
                    أضف مكافأة بسيطة تشجعك تكمّل خطتك.
                  </p>
                ) : (
                  <div className="divide-y divide-[#2A2A2A]/70">
                    {rewards.map((r: any) => {
                      const missing = Math.max(0, r.xp_required - availablePoints);
                      const canClaim = !r.is_claimed && missing === 0;
                      return (
                        <div key={r.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold text-[#FFFFFF] truncate">
                              {r.title}
                            </p>
                            <p className="text-[12px] text-[#9A9A9A]">
                              {r.is_claimed
                                ? "استلمتها"
                                : missing > 0
                                  ? `ناقصك ${missing} نقطة`
                                  : `${r.xp_required} نقطة`}
                            </p>
                          </div>
                          {r.is_claimed ? (
                            <span className="text-[12px] font-bold text-[#00BB7F]">تم</span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canClaim}
                              onClick={() => handleClaimReward(r)}
                              className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold ${
                                canClaim
                                  ? "bg-[#C4FF00] text-[#050505]"
                                  : "bg-[#1D1D1D] text-[#666666]"
                              }`}
                            >
                              استلم
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* أدوات المذاكرة: تظهر فقط لمن لديه هدف "مذاكرة" */}
            {hasStudyGoal && <StudyToolsCard onToast={showToast} />}
          </>
        )}
      </div>

      {/* شيت مهام يوم محدد */}
      <Sheet
        open={Boolean(selectedDayTasks)}
        onClose={() => setSelectedDayTasks(null)}
        title={selectedDayTasks ? formatDateArabic(selectedDayTasks.date) : ""}
      >
        {selectedDayTasks?.tasks.length === 0 ? (
          <p className="text-[15px] text-[#9A9A9A]">مفيش مهام مجدولة في اليوم ده.</p>
        ) : (
          <div className="divide-y divide-[#2A2A2A]">
            {selectedDayTasks?.tasks.map((t: any) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[15px] text-[#FFFFFF] truncate">{t.title}</span>
                <button
                  type="button"
                  onClick={async () => {
                    await goalApi.postponeTask(t.id);
                    showToast("اتنقلت لبكرة");
                    setSelectedDayTasks(null);
                    loadPlan(false);
                  }}
                  className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[12px] font-bold text-[#C4FF00] shrink-0"
                >
                  انقل لبكرة
                </button>
              </div>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}
