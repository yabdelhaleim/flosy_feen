"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { goalApi, getUser } from "@/lib/api";
import { getDomainMeta } from "@/lib/vanta";
import GoalsSubNav from "@/components/GoalsSubNav";
import {
  ArrowRight,
  RefreshCw,
  Trash2,
  Check,
  Clock,
  Snowflake,
  BarChart2,
  Wallet,
  Plus,
} from "lucide-react";

export default function GoalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState<any>(null);
  const [patterns, setPatterns] = useState<any>(null);
  const [financialSync, setFinancialSync] = useState<any>(null);
  const [savingInput, setSavingInput] = useState("");
  const [addingSavings, setAddingSavings] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadGoal = async () => {
    try {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      const res = await goalApi.getOne(id);
      setGoal(res.goal);
      setPatterns(res.patterns);
      setFinancialSync(res.financial_sync);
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
    try {
      const res = await goalApi.rebalance(id);
      showToast(res.message);
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    }
  };

  const handleDelete = async () => {
    if (!confirm("هل أنت متأكد من حذف هذا الهدف؟")) return;
    await goalApi.remove(id);
    router.push("/goals");
  };

  const handleComplete = async (taskId: number) => {
    try {
      const res = await goalApi.completeTask(taskId);
      showToast(res.message);
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    }
  };

  const handlePostpone = async (taskId: number) => {
    try {
      const res = await goalApi.postponeTask(taskId);
      showToast(res.message);
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    }
  };

  const handleSplit = async (taskId: number) => {
    try {
      const res = await goalApi.splitTask(taskId);
      showToast(res.message);
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    }
  };

  const handleAddSavings = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(savingInput);
    if (!val || val <= 0) return;
    setAddingSavings(true);
    try {
      const res = await goalApi.addSavings(id, val);
      setSavingInput("");
      showToast(res.message || "تمت إضافة المبلغ المدخر 💰");
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ أثناء الحفظ");
    } finally {
      setAddingSavings(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
      </div>
    );
  }

  if (!goal) {
    return (
      <div className="min-h-screen bg-[#050505] text-white p-6 text-center">
        <p className="text-sm font-bold mb-4">الهدف غير موجود</p>
        <Link href="/goals" className="text-[#C4FF00] text-xs font-bold">
          العودة لأهدافي
        </Link>
      </div>
    );
  }

  const tasks = goal.tasks || [];
  const completedCount = tasks.filter((t: any) => t.status === "completed").length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-5 space-y-5 select-none">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-[0_0_20px_rgba(196,255,0,0.4)]">
          {toast}
        </div>
      )}

      {/* الهيدر */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/goals"
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
              {getDomainMeta(goal.domain).icon} {getDomainMeta(goal.domain).label}
            </p>
            <h1 className="text-lg font-black text-white">{goal.title}</h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleRebalance}
            className="p-2.5 rounded-2xl bg-[#141414] border border-[#2A2A2A] text-[#C4FF00] hover:border-[#C4FF00]"
            title="إعادة توزيع المتأخر"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={handleDelete}
            className="p-2.5 rounded-2xl bg-[#141414] border border-[#2A2A2A] text-rose-400 hover:border-rose-400"
            title="حذف الهدف"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <GoalsSubNav />

      {/* ملخص التقدم */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
        <div className="flex justify-between items-center">
          <span className="text-xs font-bold text-[#9A9A9A]">نسبة الإنجاز</span>
          <span className="text-xl font-black text-[#C4FF00] font-display">{pct}%</span>
        </div>
        <div className="w-full h-2.5 bg-[#0B0B0B] border border-[#242424] rounded-full overflow-hidden">
          <div className="h-full bg-[#C4FF00] transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex justify-between text-[11px] font-bold text-[#9A9A9A] pt-1">
          <span>الموعد النهائي: {goal.deadline}</span>
          <span>
            {completedCount} / {tasks.length} مهمة
          </span>
        </div>
      </div>

      {/* كارت الربط المالي (Financial-Goal Sync) إن وجد مبلغ مستهدف */}
      {financialSync && (
        <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#C4FF00] text-[#050505] flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-[#C4FF00] uppercase">FINANCIAL SYNC</p>
                <h3 className="text-xs font-black text-white">الربط المالي بالهدف</h3>
              </div>
            </div>
            <span className="text-xs font-black text-[#C4FF00] font-display">
              {financialSync.saved_amount.toLocaleString("en-US")} / {financialSync.target_amount.toLocaleString("en-US")} ج.م
            </span>
          </div>

          <p className="text-xs text-[#E0E0E0] bg-[#0B0B0B] border border-[#242424] p-3 rounded-2xl leading-relaxed">
            💡 {financialSync.advice}
          </p>

          <form onSubmit={handleAddSavings} className="flex gap-2">
            <input
              type="number"
              min="1"
              step="1"
              value={savingInput}
              onChange={(e) => setSavingInput(e.target.value)}
              placeholder="سجل مبلغ وفرته للهدف (ج.م)"
              className="clean-input flex-1 px-3 py-2 text-xs font-bold"
            />
            <button
              type="submit"
              disabled={addingSavings}
              className="bg-[#C4FF00] text-[#050505] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3]" />
              <span>{addingSavings ? "..." : "ادخار"}</span>
            </button>
          </form>
        </div>
      )}

      {/* كارت كاشف الأنماط */}
      {patterns?.insight && (
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#C4FF00]/15 border border-[#C4FF00]/30 flex items-center justify-center text-[#C4FF00] shrink-0">
            <BarChart2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-[#C4FF00] uppercase">PATTERN DETECTOR</p>
            <p className="text-xs text-white font-semibold mt-0.5 leading-snug">{patterns.insight}</p>
          </div>
        </div>
      )}

      {/* الخط الزمني التفاعلي */}
      <div>
        <h2 className="text-sm font-black mb-4">📅 الخط الزمني للمهام</h2>
        <div className="relative border-r-2 border-[#2A2A2A] pr-5 space-y-4">
          {tasks.map((task: any) => {
            const isDone = task.status === "completed";
            return (
              <div key={task.id} className="relative">
                <div
                  className={`absolute -right-[27px] top-3 w-3.5 h-3.5 rounded-full border-2 ${
                    isDone ? "bg-[#C4FF00] border-[#C4FF00]" : "bg-[#050505] border-[#444444]"
                  }`}
                />
                <div
                  className={`bg-[#141414] border rounded-2xl p-3.5 ${
                    isDone ? "border-[#C4FF00]/30 opacity-70" : "border-[#2A2A2A]"
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#9A9A9A] mb-1">
                    <span>{task.scheduled_date}</span>
                    <span className="text-[#C4FF00] font-display">{task.duration_minutes} دقيقة</span>
                  </div>
                  <p className={`text-xs font-bold mb-2.5 ${isDone ? "line-through text-[#888888]" : "text-white"}`}>
                    {task.title}
                  </p>

                  {!isDone && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => handleComplete(task.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-[#C4FF00] text-[#050505] text-[11px] font-black flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                        <span>تم</span>
                      </button>

                      <button
                        onClick={() => handlePostpone(task.id)}
                        className="px-3 py-1.5 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] hover:text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>تأجيل</span>
                      </button>

                      {task.postpone_count >= 3 && (
                        <button
                          onClick={() => handleSplit(task.id)}
                          className="px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-300 text-[11px] font-bold flex items-center gap-1"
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
    </div>
  );
}