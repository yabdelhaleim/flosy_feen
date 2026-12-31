"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { expenseApi, getUser, goalApi, summaryApi } from "@/lib/api";
import { formatMoney, formatNumber } from "@/lib/formatters";
import { toLocalDateString } from "@/lib/vanta";
import { AppBar, ErrorState, Skeleton } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { ArrowRight } from "lucide-react";

const WEEKDAYS_AR = ["ح", "ن", "ث", "ر", "خ", "ج", "س"];
const WEEKDAYS_FULL_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export default function ReviewPage() {
  const router = useRouter();
  const [period, setPeriod] = useState<"current" | "previous">("current");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [reviewData, setReviewData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [expenses, setExpenses] = useState<any[]>([]);

  const loadReview = useCallback(async () => {
    if (!getUser()) {
      router.push("/auth/login");
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const [rev, sum, exp] = await Promise.all([
        goalApi.getWeeklyReview(),
        summaryApi.get(),
        expenseApi.getAll(),
      ]);
      setReviewData(rev);
      setSummary(sum);
      setExpenses(exp?.expenses || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadReview();
  }, [loadReview]);

  const end = new Date();
  if (period === "previous") end.setDate(end.getDate() - 7);
  const start = new Date(end);
  start.setDate(start.getDate() - 6);
  const startIso = toLocalDateString(start);
  const endIso = toLocalDateString(end);

  const weekExpenses = expenses.filter((e) => e.date >= startIso && e.date <= endIso);
  const spentWeek = weekExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
  const dailyAllowed = Number(summary?.budget?.allowed_today ?? 0);
  const allowedWeek = Math.max(0, Math.round(dailyAllowed * 7));
  const diffWeek = allowedWeek - spentWeek;

  const dayBuckets = WEEKDAYS_AR.map((short, idx) => ({
    idx,
    short,
    full: WEEKDAYS_FULL_AR[idx],
    total: 0,
  }));
  weekExpenses.forEach((e) => {
    const [y, m, d] = (e.date || "").split("-").map(Number);
    if (!y || !m || !d) return;
    const dow = new Date(y, m - 1, d, 12, 0, 0).getDay();
    dayBuckets[dow].total += Number(e.amount || 0);
  });
  const maxDaySpend = Math.max(1, ...dayBuckets.map((b) => b.total));
  const highestDay = [...dayBuckets].sort((a, b) => b.total - a.total)[0];

  const rev = reviewData?.review || {};
  const stats = reviewData?.stats || {};
  const totalTasks = rev.total_tasks ?? 0;
  const completedTasks = rev.completed_tasks ?? 0;
  const hasAnyData = totalTasks > 0 || weekExpenses.length > 0;

  const tips: string[] = [];
  if (allowedWeek > 0 && spentWeek > allowedWeek * 1.1 && highestDay.total > 0) {
    const cap = Math.max(50, Math.round(highestDay.total * 0.75));
    tips.push(`يوم ${highestDay.full} كان أعلى صرف — جرب تخليه في حدود ${formatMoney(cap, 0)} ج.م.`);
  }
  const missedTasks = Math.max(0, totalTasks - completedTasks);
  if (missedTasks > 0) {
    tips.push(`${missedTasks} مهام فاتت — وزّعهم على 3 أيام عشان ما تتضغطش.`);
  }
  const nextDue = summary?.installments?.due_soon?.[0];
  if (nextDue && allowedWeek > 0 && Number(nextDue.amount || 0) > allowedWeek) {
    tips.push(`قسط «${nextDue.title}» (${formatMoney(nextDue.amount, 0)} ج.م) قرب — اعمل حسابه بدري.`);
  }

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar
        title="مراجعة الأسبوع"
        subtitle={period === "current" ? "الأسبوع ده" : "الأسبوع اللي فات"}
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

      <div className="px-4 pt-3 space-y-3.5">
        <div className="grid grid-cols-2 gap-1.5 bg-[#141414] p-1 rounded-full">
          <button
            type="button"
            onClick={() => setPeriod("current")}
            className={`min-h-[44px] rounded-full text-[13px] font-bold ${
              period === "current" ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
            }`}
          >
            الأسبوع ده
          </button>
          <button
            type="button"
            onClick={() => setPeriod("previous")}
            className={`min-h-[44px] rounded-full text-[13px] font-bold ${
              period === "previous" ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
            }`}
          >
            الأسبوع اللي فات
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[130px] rounded-[22px]" />
            <Skeleton className="h-[140px] rounded-[22px]" />
          </div>
        ) : error ? (
          <ErrorState onRetry={loadReview} />
        ) : !hasAnyData ? (
          <div className="vanta-tonal-card p-6 text-center space-y-2">
            <p className="text-[16px] font-bold text-[#FFFFFF]">أول مراجعة بتظهر بعد أسبوع</p>
            <p className="text-[14px] text-[#9A9A9A]">
              خلّص مهامك وسجّل مصاريفك، وأرقامك هتتجمع هنا تلقائياً.
            </p>
          </div>
        ) : (
          <>
            {/* بطاقة ملخص الأسبوع المقسومة بموجة */}
            <section className="vanta-bento-tile bg-[#141414]">
              <div className="bg-[#C4FF00] text-[#050505] p-4 space-y-1">
                <span className="text-[12px] font-bold text-[#050505]/75">خلاصة الأسبوع</span>
                <p className="text-[18px] font-bold font-display">
                  خلّصت {completedTasks} من {totalTasks} مهمة
                </p>
              </div>
              <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />
              <div className="grid grid-cols-2 gap-3 p-4 pt-1 text-center">
                <div>
                  <bdi className="block text-[22px] font-bold font-display text-[#FFFFFF]">
                    {totalTasks > 0 ? `${rev.completion_rate ?? 0}%` : "—"}
                  </bdi>
                  <span className="text-[12px] text-[#9A9A9A]">الالتزام</span>
                </div>
                <div className="border-r border-[#2A2A2A]/70">
                  <bdi className="block text-[22px] font-bold font-display text-[#C4FF00]">
                    {formatNumber(rev.xp_earned ?? 0)}
                  </bdi>
                  <span className="text-[12px] text-[#9A9A9A]">نقطة الأسبوع</span>
                </div>
                <div className="pt-2 border-t border-[#2A2A2A]/70">
                  <bdi className="block text-[19px] font-bold font-display text-[#FFFFFF]">
                    {formatNumber(rev.total_minutes ?? 0)} د
                  </bdi>
                  <span className="text-[12px] text-[#9A9A9A]">تركيز</span>
                </div>
                <div className="pt-2 border-t border-r border-[#2A2A2A]/70">
                  <bdi className="block text-[19px] font-bold font-display text-[#FFFFFF]">
                    {stats.streak ?? 0} أيام
                  </bdi>
                  <span className="text-[12px] text-[#9A9A9A]">استمرارية</span>
                </div>
              </div>
            </section>

            {/* فلوس الأسبوع */}
            <section className="vanta-tonal-card p-4 space-y-3">
              <div className="flex items-center justify-between text-[15px] font-bold text-[#FFFFFF]">
                <span>صرف الأسبوع</span>
                <bdi className={diffWeek >= 0 ? "text-[#00BB7F]" : "text-[#FF2357]"}>
                  {diffWeek >= 0 ? "+" : "-"}
                  {formatMoney(Math.abs(diffWeek), 0)} ج.م
                </bdi>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-[88px] pt-2">
                {dayBuckets.map((b) => {
                  const hPct = b.total > 0 ? Math.max(16, Math.round((b.total / maxDaySpend) * 100)) : 8;
                  return (
                    <div key={b.idx} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className={`w-full rounded-[6px] ${b.total > 0 ? "bg-[#C4FF00]" : "bg-[#2A2A2A]"}`}
                        style={{ height: `${hPct}%` }}
                      />
                      <span className="text-[12px] font-semibold text-[#9A9A9A]">{b.short}</span>
                    </div>
                  );
                })}
              </div>
              <p className="text-[12px] text-[#9A9A9A]">
                صرفت {formatMoney(spentWeek, 0)} من أصل {formatMoney(allowedWeek, 0)} ج.م
              </p>
            </section>

            {tips.length > 0 && (
              <section className="vanta-tonal-card p-4 space-y-2">
                <h2 className="text-[15px] font-bold text-[#FFFFFF]">تعديلات مقترحة للأسبوع الجاي</h2>
                <ul className="space-y-1.5 text-[14px] text-[#9A9A9A]">
                  {tips.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
