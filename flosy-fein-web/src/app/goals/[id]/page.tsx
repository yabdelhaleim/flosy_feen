"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { goalApi, getUser } from "@/lib/api";
import { formatDateArabic, formatMoney } from "@/lib/formatters";
import { getDomainMeta } from "@/lib/vanta";
import {
  AppBar,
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
import {
  ArrowRight,
  BarChart2,
  Check,
  Clock,
  Plus,
  RefreshCw,
  Split,
  Trash2,
  Wallet,
} from "lucide-react";

/**
 * صفحة تفاصيل الهدف — أُعيد تصميمها وتوصيلها مباشرة من بطاقة كل هدف داخل "أهدافي"
 * تشمل: إعادة توزيع المتأخر، تقسيم المهمة، الربط المالي والادخار، كاشف الأنماط، والحذف
 */
export default function GoalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [goal, setGoal] = useState<any>(null);
  const [patterns, setPatterns] = useState<any>(null);
  const [financialSync, setFinancialSync] = useState<any>(null);
  const [savingInput, setSavingInput] = useState("");
  const [addingSavings, setAddingSavings] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  };

  const loadGoal = async () => {
    if (!getUser()) {
      router.push("/auth/login");
      return;
    }
    setError(false);
    try {
      const res = await goalApi.getOne(id);
      setGoal(res.goal);
      setPatterns(res.patterns);
      setFinancialSync(res.financial_sync);
    } catch {
      setError(true);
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
      showToast(res.message || "تم إعادة توزيع المهام المتأخرة");
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "تعذر إعادة التوزيع");
    }
  };

  const handleDelete = async () => {
    await goalApi.remove(id);
    router.push("/plan");
  };

  const handleComplete = async (taskId: number) => {
    try {
      const res = await goalApi.completeTask(taskId);
      showToast(res.message || "تم تسجيل المهمة");
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حصل خطأ");
    }
  };

  const handlePostpone = async (taskId: number) => {
    try {
      const res = await goalApi.postponeTask(taskId);
      showToast(res.message || "اتأجلت لبكرة");
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حصل خطأ");
    }
  };

  const handleSplit = async (taskId: number) => {
    try {
      const res = await goalApi.splitTask(taskId);
      showToast(res.message || "اتقسّمت المهمة لخطوات أصغر");
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "حصل خطأ");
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
      showToast(res.message || "تم تسجيل المبلغ المدخر");
      loadGoal();
    } catch (err: any) {
      showToast(err?.message || "تعذر الحفظ");
    } finally {
      setAddingSavings(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] p-4 space-y-3">
        <Skeleton className="h-[56px]" />
        <Skeleton className="h-[150px] rounded-[22px]" />
        <Skeleton className="h-[220px] rounded-[22px]" />
      </div>
    );
  }

  if (error || !goal) {
    return (
      <div className="min-h-screen bg-[#050505] p-4 space-y-3">
        <ErrorState message="الهدف مش موجود أو حصلت مشكلة في تحميله" onRetry={loadGoal} />
        <SecondaryButton onClick={() => router.push("/plan")}>رجوع لأهدافي</SecondaryButton>
      </div>
    );
  }

  const tasks = goal.tasks || [];
  const completedCount = tasks.filter((t: any) => t.status === "completed").length;
  const pct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar
        title={goal.title}
        subtitle={getDomainMeta(goal.domain).label}
        action={
          <Link
            href="/plan"
            aria-label="رجوع لأهدافي"
            className="w-[44px] h-[44px] rounded-full bg-[#141414] flex items-center justify-center text-[#FFFFFF]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
        }
      />
      <Toast message={toast} />

      <div className="px-4 pt-3 space-y-3.5">
        {/* بطاقة التقدم والإجراءات السريعة */}
        <section className="vanta-bento-tile bg-[#141414]">
          <div className="bg-[#C4FF00] text-[#050505] p-4 flex items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="text-[12px] font-bold text-[#050505]/70 block">التقدم الكلي</span>
              <p className="text-[18px] font-bold">
                {completedCount} من {tasks.length} مهمة
              </p>
              <p className="text-[12px] font-semibold text-[#050505]/75">
                الموعد: {formatDateArabic(goal.deadline)}
              </p>
            </div>
            <RingGauge value={pct} max={100} size={64} strokeWidth={6} color="#050505" label={`${pct}%`} />
          </div>
          <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={18} parallax />
          <div className="p-4 pt-1 space-y-3">
            <ProgressBar percent={pct} color="#C4FF00" />
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleRebalance}
                className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[13px] font-bold flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" />
                <span>إعادة توزيع المتأخر</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[#FF2357] text-[13px] font-bold flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>حذف الهدف</span>
              </button>
            </div>
          </div>
        </section>

        {/* الربط المالي بالهدف (لو فيه مبلغ مستهدف) */}
        {financialSync && (
          <section className="vanta-tonal-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
                <Wallet className="w-4 h-4 text-[#C4FF00]" />
                <span>مدخرات الهدف</span>
              </span>
              <bdi className="text-[14px] font-bold text-[#C4FF00] font-display">
                {formatMoney(financialSync.saved_amount, 0)} / {formatMoney(financialSync.target_amount, 0)} ج.م
              </bdi>
            </div>
            <p className="text-[14px] text-[#9A9A9A] leading-relaxed">{financialSync.advice}</p>
            <form onSubmit={handleAddSavings} className="flex gap-2">
              <input
                type="number"
                min="1"
                step="1"
                value={savingInput}
                onChange={(e) => setSavingInput(e.target.value)}
                placeholder="سجّل مبلغ ادّخرته (ج.م)"
                className="clean-input flex-1 min-h-[46px] px-3 text-[15px]"
              />
              <button
                type="submit"
                disabled={addingSavings}
                className="min-h-[46px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[14px] font-bold flex items-center gap-1 shrink-0"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>{addingSavings ? "..." : "إضافة"}</span>
              </button>
            </form>
          </section>
        )}

        {/* كاشف الأنماط */}
        {patterns?.insight && (
          <section className="vanta-tonal-card p-4 flex items-start gap-3">
            <span className="w-9 h-9 rounded-[12px] bg-[#1D1D1D] text-[#C4FF00] flex items-center justify-center shrink-0">
              <BarChart2 className="w-5 h-5" />
            </span>
            <div className="space-y-0.5">
              <span className="text-[12px] font-bold text-[#C4FF00] block">ملاحظة من التزامك</span>
              <p className="text-[14px] text-[#FFFFFF] leading-relaxed">{patterns.insight}</p>
            </div>
          </section>
        )}

        {/* خط المهام */}
        <section className="space-y-2.5">
          <h2 className="text-[16px] font-bold text-[#FFFFFF] px-1">مهام الهدف</h2>
          <div className="space-y-2">
            {tasks.map((task: any) => {
              const isDone = task.status === "completed";
              return (
                <div
                  key={task.id}
                  className={`vanta-tonal-card p-3.5 space-y-2.5 ${isDone ? "opacity-55" : ""}`}
                >
                  <div className="flex items-center justify-between text-[12px] text-[#9A9A9A]">
                    <span>{formatDateArabic(task.scheduled_date)}</span>
                    <span className="text-[#C4FF00] font-semibold">
                      {task.duration_minutes} دقيقة
                    </span>
                  </div>
                  <p className={`text-[15px] font-semibold ${isDone ? "line-through text-[#9A9A9A]" : "text-[#FFFFFF]"}`}>
                    {task.title}
                  </p>
                  {!isDone && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleComplete(task.id)}
                        className="min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center gap-1"
                      >
                        <Check className="w-4 h-4 stroke-[2.5]" />
                        <span>تم</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePostpone(task.id)}
                        className="min-h-[44px] px-3.5 rounded-full bg-[#1D1D1D] text-[#9A9A9A] text-[13px] font-semibold flex items-center gap-1"
                      >
                        <Clock className="w-4 h-4" />
                        <span>تأجيل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSplit(task.id)}
                        className="min-h-[44px] px-3.5 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[13px] font-semibold flex items-center gap-1"
                      >
                        <Split className="w-4 h-4 text-[#C4FF00]" />
                        <span>قسّمها</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <Sheet open={deleteOpen} onClose={() => setDeleteOpen(false)} title="حذف الهدف">
        <p className="text-[15px] text-[#9A9A9A]">متأكد إنك عايز تحذف الهدف ده بكل مهامه؟</p>
        <div className="space-y-2">
          <PrimaryButton onClick={handleDelete} className="rounded-full bg-[#FF2357] text-[#FFFFFF]">
            نعم، احذف الهدف
          </PrimaryButton>
          <SecondaryButton onClick={() => setDeleteOpen(false)} className="rounded-full">
            إلغاء
          </SecondaryButton>
        </div>
      </Sheet>
    </div>
  );
}
