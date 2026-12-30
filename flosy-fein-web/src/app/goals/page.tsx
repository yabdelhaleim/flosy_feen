"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goalApi, getUser } from "@/lib/api";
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
  Trophy,
  Target,
  Sparkles,
  Clapperboard,
  Bot,
} from "lucide-react";

export default function GoalsDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"today" | "goals" | "insights">("today");
  const [lowEnergyMode, setLowEnergyMode] = useState(false);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300);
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
      const res = await goalApi.getDashboard();
      setData(res);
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

  const stats = data?.stats || { xp: 0, level: 1, streak: 0, heatmap: [], low_energy_task: null };
  const goals = data?.goals || [];
  const todayTasks = data?.today_tasks || [];
  const patterns = data?.patterns;

  const displayedTasks =
    lowEnergyMode && stats.low_energy_task ? [stats.low_energy_task] : todayTasks;

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-5 space-y-5 select-none relative overflow-hidden">
      {/* خطوط نيون ديكورية */}
      <div className="pointer-events-none fixed top-20 -left-14 w-48 h-[1px] bg-[#C4FF00]/40 rotate-[25deg]" />

      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-[0_0_20px_rgba(196,255,0,0.4)]">
          {toast}
        </div>
      )}

      {/* 1. الهيدر الضخم الواضح */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] font-bold tracking-[0.22em] text-[#C4FF00] uppercase">
            VANTA · BETTER THAN YESTERDAY
          </p>
          <h1 className="text-2xl font-black text-white mt-0.5">
            أفضل من <span className="text-[#C4FF00]">الأمس.</span>
          </h1>
        </div>

        <Link
          href="/goals/new"
          className="bg-[#C4FF00] text-[#050505] px-3.5 py-2 rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-[0_0_18px_rgba(196,255,0,0.25)] active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>هدف جديد</span>
        </Link>
      </div>

      {/* 2. شريط ملخص الحالة (3 أرقام واضحة: الاستمرارية، النقاط، الأهداف) */}
      <div className="grid grid-cols-3 gap-2.5">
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
            <span className="text-lg font-black text-white font-display">{stats.xp}</span>
          </div>
          <span className="text-[10px] font-bold text-[#9A9A9A]">نقاط الخبرة</span>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <div className="flex items-center justify-center gap-1 text-[#C4FF00] mb-0.5">
            <Target className="w-4 h-4" />
            <span className="text-lg font-black text-white font-display">{goals.length}</span>
          </div>
          <span className="text-[10px] font-bold text-[#9A9A9A]">أهداف نشطة</span>
        </div>
      </div>

      {/* كروت الأدوات الذكية (مدير النمو الموحد + استوديو المحتوى) */}
      <div className="grid grid-cols-1 gap-2.5">
        <Link
          href="/goals/copilot"
          className="block bg-[#141414] border border-[#C4FF00] hover:bg-[#1A1A1A] rounded-2xl p-3.5 transition-all shadow-[0_0_20px_rgba(196,255,0,0.12)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-xs font-black text-white">المساعد الذكي للخطة (Co-Pilot) 🤖</h3>
                <p className="text-[11px] text-[#9A9A9A] mt-0.5">
                  متابعة يومية لأرقامك (يوتيوب / GitHub / بيزنس) + ملخص فيديوهات المذاكرة
                </p>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-[#C4FF00] shrink-0" />
          </div>
        </Link>

        <Link
          href="/goals/studio"
          className="block bg-[#141414] border border-[#C4FF00]/40 hover:border-[#C4FF00] rounded-2xl p-3.5 transition-all"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#1D1D1D] border border-[#C4FF00]/40 text-[#C4FF00] flex items-center justify-center shrink-0">
                <Clapperboard className="w-5 h-5 stroke-[2.2]" />
              </div>
              <div>
                <h3 className="text-xs font-black text-white">استوديو المحتوى الذكي 🎬</h3>
                <p className="text-[11px] text-[#9A9A9A] mt-0.5">
                  ابحث في ترندات يوتيوب واسحب أرقام القنوات وولّد أفكار بدون AI
                </p>
              </div>
            </div>
            <ChevronLeft className="w-4 h-4 text-[#C4FF00] shrink-0" />
          </div>
        </Link>
      </div>

      {/* 3. التبويبات الثلاث المنظمة (عشان المستخدم ميتوهش!) */}
      <div className="grid grid-cols-3 gap-2 bg-[#141414] p-1.5 rounded-2xl border border-[#2A2A2A]">
        {[
          { id: "today", label: "مهام اليوم ⚡" },
          { id: "goals", label: "كل الأهداف 🎯" },
          { id: "insights", label: "تحليلات 📊" },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`py-2.5 rounded-xl text-xs font-black transition-all ${
                active
                  ? "bg-[#C4FF00] text-[#050505] shadow-md"
                  : "text-[#9A9A9A] hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ══════════════ التبويب الأول: مهام اليوم ══════════════ */}
      {activeTab === "today" && (
        <div className="space-y-4">
          {goals.length === 0 ? (
            /* شاشة ترحيب واضحة جداً للمستخدم لأول مرة */
            <div className="bg-[#141414] border border-[#2E2E2E] rounded-3xl p-6 text-center space-y-4 shadow-xl">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center">
                <Sparkles className="w-7 h-7 stroke-[2.5]" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white">ابدأ أول هدف في 30 ثانية</h2>
                <p className="text-xs text-[#9A9A9A] mt-1 leading-relaxed">
                  حدد هدفك والموعد النهائي، والنظام هيقسمه تلقائياً لخطوات يومية بسيطة—ولو فاتك يوم هيعيد ترتيبه لوحده!
                </p>
              </div>
              <Link
                href="/goals/new"
                className="btn-primary-orange w-full py-3.5 text-sm flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                <span>أنشئ أول هدف ذكي الآن</span>
              </Link>
            </div>
          ) : (
            <>
              {/* زرار وضع الطاقة المنخفضة بوضوح */}
              <button
                onClick={() => setLowEnergyMode(!lowEnergyMode)}
                className={`w-full p-3.5 rounded-2xl border flex items-center justify-between transition-all ${
                  lowEnergyMode
                    ? "bg-[#C4FF00]/15 border-[#C4FF00] text-white"
                    : "bg-[#141414] border-[#2A2A2A] text-[#9A9A9A] hover:border-[#3A3A3A]"
                }`}
              >
                <div className="flex items-center gap-3 text-right">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${lowEnergyMode ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#C4FF00]"}`}>
                    <BatteryLow className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-black text-white">
                      {lowEnergyMode ? "وضع الطاقة المنخفضة مُفعّل 🔋" : "تعبان النهاردة؟ فعّل وضع الطاقة المنخفضة"}
                    </p>
                    <p className="text-[10px] text-[#9A9A9A]">
                      هيطلعلك أصغر خطوة (5 دقايق) عشان متكسرش سلسلتك
                    </p>
                  </div>
                </div>
                <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${lowEnergyMode ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#9A9A9A]"}`}>
                  {lowEnergyMode ? "شغال" : "تفعيل"}
                </span>
              </button>

              {displayedTasks.length === 0 ? (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-6 text-center space-y-2">
                  <p className="text-base font-black text-[#C4FF00]">أنجزت كل مهام اليوم! 🔥</p>
                  <p className="text-xs text-[#9A9A9A]">شوف باقي خطتك في تبويب «كل الأهداف» أو أضف هدف جديد.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {displayedTasks.map((task: any) => {
                    const isTimerRunning = activeTimerTaskId === task.id;
                    return (
                      <div
                        key={task.id}
                        className={`bg-[#141414] border rounded-3xl p-4 space-y-3 shadow-lg ${
                          isTimerRunning ? "border-[#C4FF00]" : "border-[#2A2A2A]"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                            <span className="text-[#C4FF00]">{task.goal?.title || "هدف"}</span>
                            <span className="text-[#9A9A9A] font-display">
                              {task.duration_minutes} دقيقة · +{task.xp_earned} XP
                            </span>
                          </div>
                          <h3 className="text-sm font-black text-white leading-snug">
                            {task.title}
                          </h3>
                        </div>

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
                            className="flex-1 bg-[#C4FF00] text-[#050505] py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                          >
                            <Check className="w-4 h-4 stroke-[3]" />
                            <span>خلصتها ✓</span>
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
                            className="px-3 py-2.5 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] hover:text-white text-xs font-bold"
                            title="تأجيل لغداً"
                          >
                            <Clock className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ══════════════ التبويب الثاني: كل الأهداف ══════════════ */}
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
              return (
                <div key={g.id} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/goals/${g.id}`} className="flex-1">
                      <h3 className="text-base font-black text-white hover:text-[#C4FF00] transition-colors">
                        {g.title}
                      </h3>
                      <p className="text-xs text-[#9A9A9A] mt-0.5 font-semibold">
                        الموعد النهائي: {g.deadline} · {done} من {total} خطوة
                      </p>
                    </Link>

                    <span className="text-lg font-black text-[#C4FF00] font-display">{pct}%</span>
                  </div>

                  <div className="w-full h-2.5 bg-[#0B0B0B] rounded-full overflow-hidden border border-[#242424]">
                    <div
                      className="h-full bg-[#C4FF00] rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Link
                      href={`/goals/${g.id}`}
                      className="flex-1 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-white text-xs font-bold flex items-center justify-center gap-1 hover:border-[#C4FF00]"
                    >
                      <span>عرض الخط الزمني</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </Link>
                    <button
                      onClick={() => handleRebalance(g.id)}
                      className="px-3 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#C4FF00] text-xs font-bold flex items-center gap-1.5 hover:border-[#C4FF00]"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إعادة جدولة</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ══════════════ التبويب الثالث: التحليلات والمكافآت ══════════════ */}
      {activeTab === "insights" && (
        <div className="space-y-4">
          {/* كاشف الأنماط */}
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#C4FF00]/15 border border-[#C4FF00]/30 flex items-center justify-center text-[#C4FF00] shrink-0">
              <BarChart2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#C4FF00] uppercase">PATTERN DETECTOR</p>
              <h4 className="text-sm font-black text-white mt-0.5">أنسب وقت لتركيزك</h4>
              <p className="text-xs text-[#9A9A9A] mt-0.5 leading-snug">
                {patterns?.insight || "أنجز أول مهمة عشان نكتشف أفضل وقت ليك!"}
              </p>
            </div>
          </div>

          {/* خريطة الالتزام */}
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

          {/* المراجعة الأسبوعية والمكافآت */}
          <Link
            href="/goals/review"
            className="block bg-[#141414] border border-[#C4FF00]/40 hover:border-[#C4FF00] rounded-3xl p-4 transition-colors"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center">
                  <Trophy className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">تقرير الأسبوع ومتجر المكافآت</h4>
                  <p className="text-xs text-[#9A9A9A]">شوف نسبة التزامك واستبدل نقاطك بمكافآت</p>
                </div>
              </div>
              <ChevronLeft className="w-5 h-5 text-[#C4FF00]" />
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}