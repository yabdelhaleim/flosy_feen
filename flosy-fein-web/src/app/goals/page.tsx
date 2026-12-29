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
} from "lucide-react";

export default function GoalsDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [lowEnergyMode, setLowEnergyMode] = useState(false);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(300); // 5 minutes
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
          showToast("انتهت الـ 5 دقايق! كمل أو اضغط تم ⚡");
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
      showToast(res.message || "تم الإنجاز! ⚡");
      if (activeTimerTaskId === taskId) setActiveTimerTaskId(null);
      loadGoals();
    } catch (e) {
      showToast("حدث خطأ أثناء التحديث");
    }
  };

  const handlePostpone = async (taskId: number) => {
    try {
      const res = await goalApi.postponeTask(taskId);
      showToast(res.message || "تم التأجيل لغداً");
      loadGoals();
    } catch (e) {
      showToast("حدث خطأ");
    }
  };

  const handleSplit = async (taskId: number) => {
    try {
      const res = await goalApi.splitTask(taskId);
      showToast(res.message || "تم تقسيم المهمة لـ 3 خطوات صغيرة 🧊");
      loadGoals();
    } catch (e) {
      showToast("حدث خطأ");
    }
  };

  const handleRebalance = async (goalId: number) => {
    try {
      const res = await goalApi.rebalance(goalId);
      showToast(res.message || "تم إعادة التوزيع 🔄");
      loadGoals();
    } catch (e) {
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
        <div className="w-10 h-10 border-2 border-[#222222] border-t-[#C4FF00] rounded-full animate-spin mb-4" />
        <p className="text-xs font-bold tracking-widest text-[#888888] uppercase">
          LOADING WAR ROOM...
        </p>
      </div>
    );
  }

  const stats = data?.stats || { xp: 0, level: 1, streak: 0, heatmap: [], low_energy_task: null };
  const goals = data?.goals || [];
  const todayTasks = data?.today_tasks || [];
  const patterns = data?.patterns;

  const displayedTasks = lowEnergyMode && stats.low_energy_task
    ? [stats.low_energy_task]
    : todayTasks;

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-6 select-none relative overflow-hidden">
      {/* خطوط نيون مائلة خفيفة في الخلفية */}
      <div className="pointer-events-none fixed top-16 -left-10 w-48 h-[1px] bg-[#C4FF00]/40 rotate-[25deg]" />
      <div className="pointer-events-none fixed top-40 -right-10 w-48 h-[1px] bg-[#C4FF00]/30 rotate-[25deg]" />

      {/* Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-[0_0_20px_rgba(196,255,0,0.4)]">
          {toast}
        </div>
      )}

      {/* 1. الهيدر الفخم */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase mb-1">
            BETTER THAN YESTERDAY
          </p>
          <h1 className="text-2xl font-black tracking-tight leading-none">
            أفضل من <span className="text-[#C4FF00]">الأمس.</span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[#111111] border border-[#222222] px-3 py-1.5 rounded-xl flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-[#C4FF00]" />
            <span className="text-xs font-black">{stats.streak}</span>
          </div>
          <div className="bg-[#111111] border border-[#222222] px-3 py-1.5 rounded-xl flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[#C4FF00]" />
            <span className="text-xs font-black">LVL {stats.level}</span>
          </div>
        </div>
      </div>

      {/* 2. أزرار التحكم السريعة */}
      <div className="grid grid-cols-3 gap-2 mb-6">
        <Link
          href="/goals/new"
          className="bg-[#C4FF00] text-[#050505] py-3 px-3 rounded-2xl font-black text-xs flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(196,255,0,0.2)] active:scale-95 transition-transform"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>هدف جديد</span>
        </Link>

        <button
          onClick={() => setLowEnergyMode(!lowEnergyMode)}
          className={`py-3 px-2 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-all ${
            lowEnergyMode
              ? "bg-[#C4FF00]/15 border-[#C4FF00] text-[#C4FF00]"
              : "bg-[#111111] border-[#222222] text-[#888888] hover:text-white"
          }`}
        >
          <BatteryLow className="w-4 h-4" />
          <span>طاقة قليلة</span>
        </button>

        <Link
          href="/goals/review"
          className="bg-[#111111] border border-[#222222] text-white py-3 px-2 rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 hover:border-[#C4FF00]/50 transition-colors"
        >
          <Trophy className="w-4 h-4 text-[#C4FF00]" />
          <span>المكافآت</span>
        </Link>
      </div>

      {/* 3. كاشف الأنماط الذكي */}
      {patterns?.insight && (
        <div className="bg-[#111111] border border-[#222222] rounded-2xl p-3.5 mb-5 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#C4FF00]/10 border border-[#C4FF00]/30 flex items-center justify-center text-[#C4FF00] shrink-0">
            <BarChart2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-[#C4FF00] uppercase tracking-wider">
              PATTERN DETECTOR
            </p>
            <p className="text-xs text-white/90 font-medium leading-snug mt-0.5">
              {patterns.insight}
            </p>
          </div>
        </div>
      )}

      {/* 4. مهام اليوم / وضع الطاقة المنخفضة */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-black tracking-wide flex items-center gap-2">
            <span>{lowEnergyMode ? "🔋 أصغر خطوة لحماية سلسلتك" : "⚡ تركيز اليوم"}</span>
          </h2>
          <span className="text-[11px] font-bold text-[#888888]">
            {displayedTasks.length} مهام
          </span>
        </div>

        {displayedTasks.length === 0 ? (
          <div className="bg-[#111111] border border-[#222222] rounded-2xl p-6 text-center">
            <p className="text-sm font-bold text-white mb-1">لا توجد مهام معلقة اليوم 🔥</p>
            <p className="text-xs text-[#888888]">أضف هدف جديد أو استمتع بيومك!</p>
          </div>
        ) : (
          <div className="space-y-3">
            {displayedTasks.map((task: any) => {
              const isTimerRunning = activeTimerTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`bg-[#111111] border rounded-2xl p-4 transition-all ${
                    isTimerRunning ? "border-[#C4FF00]" : "border-[#222222]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div>
                      <p className="text-[10px] font-bold text-[#C4FF00] mb-1">
                        {task.goal?.title || "هدف"} · {task.duration_minutes} دقيقة · +{task.xp_earned} XP
                      </p>
                      <h3 className="text-sm font-bold text-white leading-snug">
                        {task.title}
                      </h3>
                    </div>
                  </div>

                  {/* كاسر المماطلة إذا تأجلت 3 مرات */}
                  {task.postpone_count >= 3 && (
                    <button
                      onClick={() => handleSplit(task.id)}
                      className="w-full mb-3 py-2 px-3 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Snowflake className="w-3.5 h-3.5" />
                      <span>اتأجلت {task.postpone_count} مرات — اضغط لتقسيمها 3 خطوات</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleComplete(task.id)}
                      className="flex-1 bg-[#C4FF00] text-[#050505] py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>تم</span>
                    </button>

                    <button
                      onClick={() => {
                        if (isTimerRunning) {
                          setActiveTimerTaskId(null);
                        } else {
                          setSecondsLeft(300);
                          setActiveTimerTaskId(task.id);
                        }
                      }}
                      className={`px-3 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 border ${
                        isTimerRunning
                          ? "bg-[#C4FF00]/15 border-[#C4FF00] text-[#C4FF00]"
                          : "bg-[#1A1A1A] border-[#2A2A2A] text-white"
                      }`}
                    >
                      {isTimerRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isTimerRunning ? formatTime(secondsLeft) : "5 دقايق"}</span>
                    </button>

                    <button
                      onClick={() => handlePostpone(task.id)}
                      className="px-3 py-2.5 rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] text-[#888888] hover:text-white text-xs font-bold flex items-center gap-1"
                      title="تأجيل لغداً"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. خريطة الحرارة (90 يوم) */}
      <div className="bg-[#111111] border border-[#222222] rounded-2xl p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-black text-white">خريطة الالتزام (90 يوم)</span>
          <span className="text-[10px] font-bold text-[#C4FF00]">{stats.xp} XP TOTAL</span>
        </div>
        <div className="grid grid-cols-15 gap-1">
          {stats.heatmap.map((cell: any, idx: number) => {
            const bg =
              cell.count === 0
                ? "bg-[#1C1C1C]"
                : cell.count === 1
                ? "bg-[#C4FF00]/35"
                : cell.count === 2
                ? "bg-[#C4FF00]/70"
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

      {/* 6. الأهداف النشطة */}
      <div>
        <h2 className="text-sm font-black tracking-wide mb-3">🎯 أهدافك النشطة</h2>
        {goals.length === 0 ? (
          <Link
            href="/goals/new"
            className="block bg-[#111111] border border-dashed border-[#333333] rounded-2xl p-6 text-center hover:border-[#C4FF00] transition-colors"
          >
            <p className="text-sm font-bold text-white mb-1">ابدأ أول هدف ذكي الآن</p>
            <p className="text-xs text-[#888888]">اختر من قوالب البرمجة، المحتوى، البيزنس، أو الادخار</p>
          </Link>
        ) : (
          <div className="space-y-3">
            {goals.map((g: any) => {
              const total = g.tasks_count || 1;
              const done = g.completed_tasks_count || 0;
              const pct = Math.round((done / total) * 100);
              return (
                <div
                  key={g.id}
                  className="bg-[#111111] border border-[#222222] rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between mb-2">
                    <Link href={`/goals/${g.id}`} className="flex-1">
                      <h3 className="text-sm font-black text-white hover:text-[#C4FF00] transition-colors">
                        {g.title}
                      </h3>
                      <p className="text-[11px] text-[#888888] mt-0.5">
                        الموعد النهائي: {g.deadline} · {done}/{total} مهمة
                      </p>
                    </Link>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRebalance(g.id)}
                        className="p-2 rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] text-[#C4FF00] hover:bg-[#C4FF00]/10"
                        title="إعادة توزيع المهام الفائتة"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <Link
                        href={`/goals/${g.id}`}
                        className="p-2 rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] text-white"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* شريط التقدم النيون */}
                  <div className="w-full h-2 bg-[#1D1D1D] rounded-full overflow-hidden mt-2">
                    <div
                      className="h-full bg-[#C4FF00] rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-bold text-[#888888] mt-1.5">
                    <span>الإنجاز</span>
                    <span className="text-[#C4FF00]">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}