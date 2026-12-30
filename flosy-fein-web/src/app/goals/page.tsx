"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goalApi, copilotApi, getUser } from "@/lib/api";
import { getDomainMeta, toLocalDateString } from "@/lib/vanta";
import GoalsSubNav from "@/components/GoalsSubNav";
import {
  Flame,
  Zap,
  Plus,
  BatteryLow,
  Check,
  Clock,
  RefreshCw,
  BarChart2,
  Play,
  Square,
  Snowflake,
  ChevronLeft,
  Target,
  Sparkles,
  User,
} from "lucide-react";

export default function GoalsDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [leadCampaign, setLeadCampaign] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"today" | "goals" | "heatmap">("today");
  const [lowEnergyMode, setLowEnergyMode] = useState(false);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);
  const [rebalancingAll, setRebalancingAll] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadGoals = async () => {
    try {
      const user = getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }
      const [res, campaigns] = await Promise.all([
        goalApi.getDashboard(),
        copilotApi.getCampaigns().catch(() => []),
      ]);
      setData(res);
      setLeadCampaign(campaigns?.[0] ?? null);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGoals();
  }, []);

  useEffect(() => {
    if (activeTimerTaskId === null) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setActiveTimerTaskId(null);
          showToast("خلصت 5 دقايق تركيز! كمل أو اضغط تم ⚡");
          return 300;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeTimerTaskId]);

  const handleComplete = async (taskId: number) => {
    try {
      const res = await goalApi.completeTask(taskId);
      showToast(res.message || "عاش! تم الإنجاز ⚡");
      if (activeTimerTaskId === taskId) setActiveTimerTaskId(null);
      loadGoals();
    } catch {
      showToast("حدث خطأ أثناء التحديث");
    }
  };

  const handlePostpone = async (taskId: number) => {
    try {
      const res = await goalApi.postponeTask(taskId);
      showToast(res.message || "تم التأجيل لغداً");
      loadGoals();
    } catch {
      showToast("حدث خطأ");
    }
  };

  const handleSplit = async (taskId: number) => {
    try {
      const res = await goalApi.splitTask(taskId);
      showToast(res.message || "تم تقسيم المهمة لـ 3 خطوات بسيطة 🧊");
      loadGoals();
    } catch {
      showToast("حدث خطأ");
    }
  };

  const handleRebalance = async (goalId: number) => {
    try {
      const res = await goalApi.rebalance(goalId);
      showToast(res.message || "تم إعادة جدولة المتأخر 🔄");
      loadGoals();
    } catch {
      showToast("حدث خطأ");
    }
  };

  const handleRebalanceAllOverdue = async (goalIds: number[]) => {
    if (goalIds.length === 0) return;
    setRebalancingAll(true);
    try {
      for (const gid of goalIds) {
        await goalApi.rebalance(gid);
      }
      showToast("تم إعادة توزيع كل المهام الفائتة بذكاء بدون ضغط 🔄");
      await loadGoals();
    } catch {
      showToast("حدث خطأ أثناء إعادة التوزيع");
    } finally {
      setRebalancingAll(false);
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center p-6">
        <div className="w-9 h-9 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin mb-4" />
        <p className="text-xs font-extrabold tracking-widest text-[#C4FF00] uppercase">
          LOADING GOALS...
        </p>
      </div>
    );
  }

  const stats = data?.stats || { xp: 0, available_xp: 0, level: 1, streak: 0, heatmap: [], low_energy_task: null };
  const goals = data?.goals || [];
  const todayTasks = data?.today_tasks || [];
  const patterns = data?.patterns;
  const todayStr = toLocalDateString();
  const overdueGoalIds: number[] = Array.from(
    new Set(
      todayTasks
        .filter((t: any) => t.scheduled_date && t.scheduled_date < todayStr && t.goal_id)
        .map((t: any) => Number(t.goal_id))
    )
  );
  const overdueCount = todayTasks.filter(
    (t: any) => t.scheduled_date && t.scheduled_date < todayStr
  ).length;

  const displayedTasks =
    lowEnergyMode && stats.low_energy_task ? [stats.low_energy_task] : todayTasks;

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-5 space-y-4 select-none relative overflow-hidden">
      <div className="pointer-events-none fixed top-20 -left-14 w-48 h-[1px] bg-[#C4FF00]/35 rotate-[25deg]" />

      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-[0_0_20px_rgba(196,255,0,0.4)]">
          {toast}
        </div>
      )}

      {/* 1. الهيدر الواضح */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-bold tracking-[0.22em] text-[#C4FF00] uppercase">
            VANTA · BETTER THAN YESTERDAY
          </p>
          <h1 className="text-2xl font-black text-white mt-0.5">
            أفضل من <span className="text-[#C4FF00]">الأمس.</span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/profile"
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-[#C4FF00] hover:border-[#C4FF00]"
            title="حسابي"
          >
            <User className="w-4 h-4" />
          </Link>
          <Link
            href="/goals/new"
            className="bg-[#C4FF00] text-[#050505] px-3.5 py-2.5 rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-[0_0_18px_rgba(196,255,0,0.25)] active:scale-95 transition-transform"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>هدف جديد</span>
          </Link>
        </div>
      </div>

      {/* 2. شريط التنقل الموحد لقسم الأهداف (واضح ومرتب بدون زحمة) */}
      <GoalsSubNav />

      {/* 3. شريط الحالة المختصر */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[#C4FF00] mb-0.5">
            <Flame className="w-4 h-4" />
            <span className="text-lg font-black text-white font-display">{stats.streak}</span>
          </div>
          <span className="text-[10px] font-bold text-[#9A9A9A]">أيام متواصلة</span>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[#C4FF00] mb-0.5">
            <Zap className="w-4 h-4" />
            <span className="text-lg font-black text-white font-display">{stats.available_xp ?? stats.xp}</span>
          </div>
          <span className="text-[10px] font-bold text-[#9A9A9A]">نقاط متاحة</span>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[#C4FF00] mb-0.5">
            <Target className="w-4 h-4" />
            <span className="text-lg font-black text-white font-display">{goals.length}</span>
          </div>
          <span className="text-[10px] font-bold text-[#9A9A9A]">أهداف نشطة</span>
        </div>
      </div>

      {/* 4. تبويبات المهام والأهداف والخريطة */}
      <div className="grid grid-cols-3 gap-2 bg-[#141414] p-1.5 rounded-2xl border border-[#2A2A2A]">
        {[
          { id: "today", label: "تركيز اليوم ⚡" },
          { id: "goals", label: "خطط الأهداف 🎯" },
          { id: "heatmap", label: "الالتزام 🟩" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`py-2 rounded-xl text-xs font-black transition-all ${
              activeTab === tab.id ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A] hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ══════════════ 1. تركيز اليوم ══════════════ */}
      {activeTab === "today" && (
        <div className="space-y-3.5">
          {goals.length === 0 ? (
            <div className="bg-[#141414] border border-[#2E2E2E] rounded-3xl p-6 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center">
                <Sparkles className="w-6 h-6 stroke-[2.5]" />
              </div>
              <div>
                <h2 className="text-base font-black text-white">ابدأ أول هدف في 30 ثانية</h2>
                <p className="text-xs text-[#9A9A9A] mt-1 leading-relaxed">
                  اكتب هدفك والموعد النهائي، والنظام هيقسمه لخطوات يومية بسيطة—أو افتح «مدير النمو» لمتابعة أرقام قناتك ومشروعك تلقائياً.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/goals/new"
                  className="btn-primary-orange py-3 text-xs flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>هدف يومي</span>
                </Link>
                <Link
                  href="/goals/copilot"
                  className="py-3 rounded-2xl bg-[#1D1D1D] border border-[#C4FF00]/40 text-[#C4FF00] text-xs font-black flex items-center justify-center"
                >
                  خطة نمو (Co-Pilot)
                </Link>
              </div>
            </div>
          ) : (
            <>
              {leadCampaign && (
                <Link
                  href="/goals/copilot"
                  className="block bg-[#141414] border border-[#C4FF00]/35 hover:border-[#C4FF00] rounded-2xl p-3.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black text-[#C4FF00] uppercase">
                        توجيه مدير النمو · {leadCampaign.campaign?.title}
                      </p>
                      <p className="text-xs font-bold text-white mt-0.5 truncate">
                        التقدم الحالي: {leadCampaign.progress_pct ?? 0}% — اضغط لعرض الخطة والأدوات
                      </p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-[#C4FF00] shrink-0" />
                  </div>
                </Link>
              )}

              {overdueCount > 0 && (
                <div className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-black text-amber-200">
                      عندك {overdueCount} مهام متأخرة من أيام فاتت
                    </p>
                    <p className="text-[10px] text-[#9A9A9A] mt-0.5">
                      اضغط عشان المساعد يعيد توزيعها على الأيام القادمة بدون تراكم
                    </p>
                  </div>
                  <button
                    onClick={() => handleRebalanceAllOverdue(overdueGoalIds)}
                    disabled={rebalancingAll}
                    className="px-3 py-2 rounded-xl bg-[#C4FF00] text-[#050505] text-[11px] font-black shrink-0 flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${rebalancingAll ? "animate-spin" : ""}`} />
                    <span>توزيع ذكي</span>
                  </button>
                </div>
              )}

              <button
                onClick={() => setLowEnergyMode(!lowEnergyMode)}
                className={`w-full p-3 rounded-2xl border flex items-center justify-between transition-all ${
                  lowEnergyMode
                    ? "bg-[#C4FF00]/15 border-[#C4FF00] text-white"
                    : "bg-[#141414] border-[#2A2A2A] text-[#9A9A9A]"
                }`}
              >
                <div className="flex items-center gap-2.5 text-right">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${lowEnergyMode ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#C4FF00]"}`}>
                    <BatteryLow className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-black text-white">
                      {lowEnergyMode ? "وضع الطاقة المنخفضة شغال 🔋" : "طاقتك قليلة النهاردة؟"}
                    </p>
                    <p className="text-[10px] text-[#9A9A9A]">يعرض أصغر خطوة (5 دقايق) لحماية سلسلتك</p>
                  </div>
                </div>
                <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${lowEnergyMode ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#9A9A9A]"}`}>
                  {lowEnergyMode ? "مفعّل" : "تفعيل"}
                </span>
              </button>

              {displayedTasks.length === 0 ? (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-6 text-center space-y-1.5">
                  <p className="text-sm font-black text-[#C4FF00]">أنجزت كل مهام اليوم! 🔥</p>
                  <p className="text-xs text-[#9A9A9A]">تقدر تفتح «مدير النمو» لمتابعة تقدم خطتك أو تضيف هدف جديد.</p>
                </div>
              ) : (
                displayedTasks.map((task: any) => {
                  const isTimerRunning = activeTimerTaskId === task.id;
                  const domainMeta = getDomainMeta(task.goal?.domain);
                  const isOverdue = Boolean(task.scheduled_date && task.scheduled_date < todayStr);
                  return (
                    <div
                      key={task.id}
                      className={`bg-[#141414] border rounded-3xl p-4 space-y-3 ${
                        isTimerRunning ? "border-[#C4FF00]" : "border-[#2A2A2A]"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                          <span className="text-[#C4FF00] flex items-center gap-1">
                            <span>{domainMeta.icon}</span>
                            <span>{task.goal?.title || "هدف"}</span>
                            {isOverdue && (
                              <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded-full">
                                متأخرة
                              </span>
                            )}
                          </span>
                          <span className="text-[#9A9A9A] font-display">
                            {task.duration_minutes} د · +{task.xp_earned} XP
                          </span>
                        </div>
                        <h3 className="text-sm font-black text-white leading-snug">{task.title}</h3>
                      </div>

                      {task.goal?.domain === "content" && (
                        <Link
                          href="/goals/studio?tab=research"
                          className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#C4FF00] bg-[#1D1D1D] border border-[#2E2E2E] hover:border-[#C4FF00] px-3 py-1.5 rounded-xl"
                        >
                          <span>🎬 افتح أداة العناوين والترندات</span>
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </Link>
                      )}
                      {task.goal?.domain === "study" && (
                        <Link
                          href="/goals/studio?tab=study"
                          className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#C4FF00] bg-[#1D1D1D] border border-[#2E2E2E] hover:border-[#C4FF00] px-3 py-1.5 rounded-xl"
                        >
                          <span>📚 لخّص فيديو المذاكرة الآن</span>
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </Link>
                      )}
                      {(task.goal?.domain === "business" || task.goal?.domain === "finance") && (
                        <Link
                          href="/expenses"
                          className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#C4FF00] bg-[#1D1D1D] border border-[#2E2E2E] hover:border-[#C4FF00] px-3 py-1.5 rounded-xl"
                        >
                          <span>💰 سجل أو راجع مصاريف الحملة</span>
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </Link>
                      )}
                      {task.goal?.domain === "coding" && (
                        <Link
                          href="/goals/copilot"
                          className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#C4FF00] bg-[#1D1D1D] border border-[#2E2E2E] hover:border-[#C4FF00] px-3 py-1.5 rounded-xl"
                        >
                          <span>💻 متابعة تقدم GitHub والنمو</span>
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </Link>
                      )}

                      {task.postpone_count >= 3 && (
                        <button
                          onClick={() => handleSplit(task.id)}
                          className="w-full py-2 px-3 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Snowflake className="w-3.5 h-3.5" />
                          <span>تأجلت {task.postpone_count} مرات — قسّمها 3 خطوات صغيرة</span>
                        </button>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleComplete(task.id)}
                          className="flex-1 bg-[#C4FF00] text-[#050505] py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>تم ✓</span>
                        </button>

                        <button
                          onClick={() => {
                            if (isTimerRunning) setActiveTimerTaskId(null);
                            else {
                              setSecondsLeft(300);
                              setActiveTimerTaskId(task.id);
                            }
                          }}
                          className={`px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 border ${
                            isTimerRunning
                              ? "bg-[#C4FF00]/15 border-[#C4FF00] text-[#C4FF00]"
                              : "bg-[#1D1D1D] border-[#2E2E2E] text-white"
                          }`}
                        >
                          {isTimerRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 text-[#C4FF00]" />}
                          <span className="font-display">{isTimerRunning ? formatTime(secondsLeft) : "5 دقايق"}</span>
                        </button>

                        <button
                          onClick={() => handlePostpone(task.id)}
                          className="px-3 py-2.5 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] hover:text-white"
                          title="تأجيل لغداً"
                        >
                          <Clock className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      )}

      {/* ══════════════ 2. خطط الأهداف ══════════════ */}
      {activeTab === "goals" && (
        <div className="space-y-3">
          {goals.length === 0 ? (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-8 text-center space-y-3">
              <p className="text-sm font-bold text-[#9A9A9A]">معندكش أهداف مسجلة حالياً</p>
              <Link href="/goals/new" className="btn-primary-orange inline-block px-5 py-2.5 text-xs">
                + أنشئ هدف جديد
              </Link>
            </div>
          ) : (
            goals.map((g: any) => {
              const total = g.tasks_count || 1;
              const done = g.completed_tasks_count || 0;
              const pct = Math.round((done / total) * 100);
              const gDomain = getDomainMeta(g.domain);
              return (
                <div key={g.id} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/goals/${g.id}`} className="flex-1">
                      <h3 className="text-sm font-black text-white hover:text-[#C4FF00] transition-colors flex items-center gap-1.5">
                        <span>{gDomain.icon}</span>
                        <span>{g.title}</span>
                      </h3>
                      <p className="text-[11px] text-[#9A9A9A] mt-0.5 font-semibold">
                        الموعد: {g.deadline} · {done} من {total} خطوة
                      </p>
                    </Link>
                    <span className="text-lg font-black text-[#C4FF00] font-display">{pct}%</span>
                  </div>

                  <div className="w-full h-2 bg-[#0B0B0B] rounded-full overflow-hidden">
                    <div className="h-full bg-[#C4FF00] rounded-full" style={{ width: `${pct}%` }} />
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/goals/${g.id}`}
                      className="flex-1 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-white text-xs font-bold flex items-center justify-center gap-1 hover:border-[#C4FF00]"
                    >
                      <span>التفاصيل والخط الزمني</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      onClick={() => handleRebalance(g.id)}
                      className="px-3 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#C4FF00] text-xs font-bold flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إعادة توزيع</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ══════════════ 3. الالتزام وكاشف الأنماط ══════════════ */}
      {activeTab === "heatmap" && (
        <div className="space-y-4">
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-[#C4FF00]/15 border border-[#C4FF00]/30 flex items-center justify-center text-[#C4FF00] shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#C4FF00] uppercase">PATTERN DETECTOR</p>
              <p className="text-xs text-white font-semibold mt-0.5 leading-snug">
                {patterns?.insight || "أنجز أول مهمة عشان نكتشف أفضل وقت ليك!"}
              </p>
            </div>
          </div>

          <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-white">خريطة الالتزام (آخر 90 يوم)</h4>
              <span className="text-[10px] font-bold text-[#9A9A9A]">أقل ░░ الأكثر</span>
            </div>
            <div className="grid grid-cols-15 gap-1">
              {stats.heatmap.map((cell: any, idx: number) => {
                const bg =
                  cell.count === 0
                    ? "bg-[#222222]"
                    : cell.count === 1
                    ? "bg-[#C4FF00]/40"
                    : cell.count === 2
                    ? "bg-[#C4FF00]/75"
                    : "bg-[#C4FF00]";
                return (
                  <div
                    key={idx}
                    title={`${cell.date}: ${cell.count} مهام`}
                    className={`w-full aspect-square rounded-[3px] ${bg}`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
