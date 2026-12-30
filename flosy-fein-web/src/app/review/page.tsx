"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { expenseApi, getUser, goalApi, summaryApi } from "@/lib/api";
import { formatMoney, formatNumber } from "@/lib/formatters";
import { toLocalDateString } from "@/lib/vanta";
import { AppBar, Card, ErrorState, Skeleton } from "@/components/ui";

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
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadReview();
  }, [loadReview]);

  // حساب نطاق الأسبوع المختار (7 أيام)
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
  const isOverBudget = allowedWeek > 0 && spentWeek > allowedWeek;

  // توزيع الصرف على 7 أيام الأسبوع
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

  // القواعد الثابتة الثلاث فقط للاقتراحات
  const rules: string[] = [];
  if (allowedWeek > 0 && spentWeek > allowedWeek * 1.1 && highestDay.total > 0) {
    const cap = Math.max(50, Math.round(highestDay.total * 0.75));
    rules.push(`يوم ${highestDay.full} كان أعلى صرف — حدد سقف ${formatMoney(cap, 0)} لليوم ده.`);
  }
  const missedTasks = Math.max(0, totalTasks - completedTasks);
  if (missedTasks > 0) {
    rules.push(`${missedTasks} مهام فاتوا، قسّمهم على 3 أيام عشان متتضغطش.`);
  }
  const nextDue = summary?.installments?.due_soon?.[0];
  if (nextDue && allowedWeek > 0 && Number(nextDue.amount || 0) > allowedWeek) {
    rules.push(`عندك قسط «${nextDue.title}» بـ ${formatMoney(nextDue.amount, 0)} الأسبوع الجاي — ظبط الوتيرة بدري.`);
  }

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar
        title="مراجعتي"
        subtitle={period === "current" ? "الأسبوع ده" : "الأسبوع اللي فات"}
        action={
          <button
            type="button"
            onClick={() => setPeriod(period === "current" ? "previous" : "current")}
            className="min-h-[36px] px-3 rounded-[999px] border border-[#3A3A3A] text-[12px] font-semibold text-[#FFFFFF]"
          >
            {period === "current" ? "الأسبوع اللي فات" : "الأسبوع ده"}
          </button>
        }
      />

      <div className="p-4 space-y-3">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[36px]" />
            <Skeleton className="h-[160px]" />
            <Skeleton className="h-[120px]" />
          </div>
        ) : error ? (
          <ErrorState onRetry={loadReview} />
        ) : !hasAnyData ? (
          <Card className="py-6 text-center space-y-1.5">
            <p className="text-[15px] font-bold text-[#FFFFFF]">أول مراجعة بتظهر بعد 7 أيام</p>
            <p className="text-[13px] text-[#9A9A9A]">
              سجّل مصاريفك وخلّص مهامك، وأرقام الأسبوع هتتجمع هنا تلقائياً.
            </p>
          </Card>
        ) : (
          <>
            {/* 2. جملة الحكم */}
            <p className="text-[15px] font-bold leading-[1.5] text-[#FFFFFF] font-display tabular-nums">
              {period === "current" ? "الأسبوع ده" : "الأسبوع اللي فات"}:{" "}
              <bdi>{completedTasks}</bdi> من <bdi>{totalTasks}</bdi> مهمة، و{" "}
              <bdi className={isOverBudget ? "text-[#FF2357]" : "text-[#FFFFFF]"}>
                {formatMoney(spentWeek, 0)}
              </bdi>{" "}
              من <bdi>{formatMoney(allowedWeek, 0)}</bdi>.
            </p>

            {/* 3. أربع مربعات 2×2 */}
            <div className="grid grid-cols-2 gap-3">
              <Card className="space-y-1">
                <span className="text-[11px] font-semibold text-[#9A9A9A] block">الالتزام</span>
                <p className="text-[15px] font-bold text-[#FFFFFF] font-display tabular-nums">
                  {totalTasks > 0 ? <bdi>{rev.completion_rate ?? 0}%</bdi> : <span className="text-[#9A9A9A]">مفيش بيانات</span>}
                </p>
              </Card>
              <Card className="space-y-1">
                <span className="text-[11px] font-semibold text-[#9A9A9A] block">دقايق التركيز</span>
                <p className="text-[15px] font-bold text-[#FFFFFF] font-display tabular-nums">
                  {(rev.total_minutes ?? 0) > 0 ? (
                    <bdi>{formatNumber(rev.total_minutes)}</bdi>
                  ) : (
                    <span className="text-[#9A9A9A]">مفيش بيانات</span>
                  )}
                </p>
              </Card>
              <Card className="space-y-1">
                <span className="text-[11px] font-semibold text-[#9A9A9A] block">نقاط الأسبوع</span>
                <p className="text-[15px] font-bold text-[#FFFFFF] font-display tabular-nums">
                  {(rev.xp_earned ?? 0) > 0 ? (
                    <bdi>{formatNumber(rev.xp_earned)} XP</bdi>
                  ) : (
                    <span className="text-[#9A9A9A]">مفيش بيانات</span>
                  )}
                </p>
              </Card>
              <Card className="space-y-1">
                <span className="text-[11px] font-semibold text-[#9A9A9A] block">الستريك</span>
                <p className="text-[15px] font-bold text-[#FFFFFF] font-display tabular-nums">
                  {(stats.streak ?? 0) > 0 ? (
                    <bdi>{stats.streak} أيام</bdi>
                  ) : (
                    <span className="text-[#9A9A9A]">مفيش بيانات</span>
                  )}
                </p>
              </Card>
            </div>

            {/* 4. فلوس الأسبوع */}
            <Card className="space-y-2">
              <h2 className="text-[15px] font-bold text-[#FFFFFF]">فلوس الأسبوع</h2>
              <div className="divide-y divide-[#2A2A2A] text-[14px] font-display tabular-nums">
                <div className="py-2 flex justify-between">
                  <span className="text-[#9A9A9A]">صرفت</span>
                  <bdi className="font-semibold text-[#FFFFFF]">{formatMoney(spentWeek, 0)}</bdi>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9A9A9A]">كان مسموح</span>
                  <bdi className="font-semibold text-[#FFFFFF]">{formatMoney(allowedWeek, 0)}</bdi>
                </div>
                <div className="py-2 flex justify-between">
                  <span className="text-[#9A9A9A]">الفرق</span>
                  <bdi
                    className={`font-bold ${
                      diffWeek >= 0 ? "text-[#00BB7F]" : "text-[#FF2357]"
                    }`}
                  >
                    {diffWeek >= 0 ? "+" : "-"}
                    {formatMoney(Math.abs(diffWeek), 0)}
                  </bdi>
                </div>
              </div>
            </Card>

            {/* 5. إمتى بتصرف أكتر */}
            <Card className="space-y-3">
              <h2 className="text-[15px] font-bold text-[#FFFFFF]">إمتى بتصرف أكتر</h2>
              <div className="grid grid-cols-7 gap-2 items-end h-[88px] pt-2">
                {dayBuckets.map((b) => {
                  const hPct = b.total > 0 ? Math.max(15, Math.round((b.total / maxDaySpend) * 100)) : 8;
                  return (
                    <div key={b.idx} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div
                        className="w-full rounded-[4px] bg-[#9A9A9A]"
                        style={{ height: `${hPct}%`, opacity: b.total > 0 ? 1 : 0.25 }}
                      />
                      <span className="text-[11px] font-semibold text-[#9A9A9A]">{b.short}</span>
                    </div>
                  );
                })}
              </div>
              {highestDay.total > 0 && (
                <p className="text-[12px] text-[#9A9A9A] font-display tabular-nums">
                  أكتر يوم {highestDay.full}، <bdi>{formatMoney(highestDay.total, 0)}</bdi>
                </p>
              )}
            </Card>

            {/* 6. إيه اللي يتغير الأسبوع الجاي (يظهر بس لما قاعدة تتحقق) */}
            {rules.length > 0 && (
              <Card className="space-y-2">
                <h2 className="text-[15px] font-bold text-[#FFFFFF]">إيه اللي يتغير الأسبوع الجاي</h2>
                <ul className="space-y-1.5 text-[13px] text-[#9A9A9A]">
                  {rules.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}
