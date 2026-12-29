"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { goalApi } from "@/lib/api";
import { ArrowRight, RefreshCw, Trash2, Check, Clock, Snowflake } from "lucide-react";

export default function GoalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState<any>(null);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadGoal = async () => {
    try {
      const res = await goalApi.getOne(id);
      setGoal(res.goal);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) loadGoal();
  }, [id]);

  const handleRebalance = async () => {
    const res = await goalApi.rebalance(id);
    showToast(res.message);
    loadGoal();
  };

  const handleDelete = async () => {
    await goalApi.remove(id);
    router.push("/goals");
  };

  const handleComplete = async (taskId: number) => {
    const res = await goalApi.completeTask(taskId);
    showToast(res.message);
    loadGoal();
  };

  const handleSplit = async (taskId: number) => {
    const res = await goalApi.splitTask(taskId);
    showToast(res.message);
    loadGoal();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#222] border-t-[#C4FF00] rounded-full animate-spin" />
      </div>
    );
  }

  if (!goal) {
    return (
      <div className="min-h-screen bg-[#050505] text-white p-6 text-center">
        <p className="text-sm font-bold mb-4">الهدف غير موجود</p>
        <Link href="/goals" className="text-[#C4FF00] text-xs font-bold">العودة</Link>
      </div>
    );
  }

  const tasks = goal.tasks || [];
  const completedCount = tasks.filter((t: any) => t.status === "completed").length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-6 select-none">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black">
          {toast}
        </div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/goals"
            className="w-10 h-10 rounded-xl bg-[#111111] border border-[#222222] flex items-center justify-center text-white"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[10px] font-bold text-[#C4FF00] uppercase">GOAL TIMELINE</p>
            <h1 className="text-lg font-black">{goal.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRebalance}
            className="p-2.5 rounded-xl bg-[#111111] border border-[#222222] text-[#C4FF00]"
            title="إعادة توزيع"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={handleDelete}
            className="p-2.5 rounded-xl bg-[#111111] border border-[#222222] text-rose-400"
            title="حذف"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ملخص التقدم */}
      <div className="bg-[#111111] border border-[#222222] rounded-2xl p-4 mb-6">
        <div className="flex justify-between items-center mb-2">
          <span className="text-xs font-bold text-[#888888]">نسبة الإنجاز</span>
          <span className="text-lg font-black text-[#C4FF00]">{pct}%</span>
        </div>
        <div className="w-full h-2.5 bg-[#1D1D1D] rounded-full overflow-hidden">
          <div className="h-full bg-[#C4FF00] transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex justify-between text-[11px] text-[#888888] mt-3">
          <span>الموعد النهائي: {goal.deadline}</span>
          <span>{completedCount} / {tasks.length} مهمة</span>
        </div>
      </div>

      {/* الخط الزمني التفاعلي */}
      <h2 className="text-sm font-black mb-4">📅 الخط الزمني للمهام</h2>
      <div className="relative border-r-2 border-[#222222] pr-5 space-y-4">
        {tasks.map((task: any) => {
          const isDone = task.status === "completed";
          return (
            <div key={task.id} className="relative">
              <div
                className={`absolute -right-[27px] top-3 w-3.5 h-3.5 rounded-full border-2 ${
                  isDone
                    ? "bg-[#C4FF00] border-[#C4FF00]"
                    : "bg-[#050505] border-[#444444]"
                }`}
              />
              <div
                className={`bg-[#111111] border rounded-2xl p-3.5 ${
                  isDone ? "border-[#C4FF00]/30 opacity-70" : "border-[#222222]"
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-[#888888] mb-1">
                  <span>{task.scheduled_date}</span>
                  <span className="text-[#C4FF00]">{task.duration_minutes} دقيقة</span>
                </div>
                <p className={`text-xs font-bold mb-2.5 ${isDone ? "line-through text-[#888888]" : "text-white"}`}>
                  {task.title}
                </p>

                {!isDone && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleComplete(task.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#C4FF00] text-[#050505] text-[11px] font-black flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>تم</span>
                    </button>
                    {task.postpone_count >= 3 && (
                      <button
                        onClick={() => handleSplit(task.id)}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Snowflake className="w-3.5 h-3.5" />
                        <span>تقسيم 3 خطوات</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}