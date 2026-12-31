"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getUser, summaryApi } from "@/lib/api";
import { formatMoney } from "@/lib/formatters";
import { toLocalDateString } from "@/lib/vanta";
import {
  AppBar,
  Card,
  DateText,
  ErrorState,
  MoneyText,
  PrimaryButton,
  ProgressBar,
  Skeleton,
  Toast,
} from "@/components/ui";
import { ExpenseSheet } from "@/components/vanta/ExpenseSheet";
import { SalarySheet } from "@/components/vanta/SalarySheet";
import { BudgetBreakdownSheet } from "@/components/vanta/BudgetBreakdownSheet";
import { TodayTasksCard } from "@/components/vanta/TodayTasksCard";

export default function TodayPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [salaryOpen, setSalaryOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [noteDismissed, setNoteDismissed] = useState(false);
  const [showNotifBanner, setShowNotifBanner] = useState(false);

  const [toast, setToast] = useState("");
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadToday = useCallback(
    async (isInitial = false) => {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      if (isInitial) setLoading(true);
      else setRefreshing(true);
      setError(false);

      try {
        const res = await summaryApi.get();
        setSummary(res);
      } catch (e) {
        console.error(e);
        setError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadToday(true);
    if (typeof window !== "undefined") {
      const todayKey = `vanta_note_dismissed_${toLocalDateString()}`;
      setNoteDismissed(localStorage.getItem(todayKey) === "1");
    }
  }, [loadToday]);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      const hasDueSoon = (summary?.installments?.due_soon?.length ?? 0) > 0;
      setShowNotifBanner(Notification.permission === "default" && hasDueSoon);
    }
  }, [summary]);

  const handleEnableNotifications = async () => {
    if (!("Notification" in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setShowNotifBanner(false);
      if (perm === "granted") {
        showToast("تم تفعيل الإشعارات");
      }
    } catch {
      setShowNotifBanner(false);
    }
  };

  const dismissNoteToday = () => {
    const todayKey = `vanta_note_dismissed_${toLocalDateString()}`;
    localStorage.setItem(todayKey, "1");
    setNoteDismissed(true);
  };

  // قاعدة الملاحظة الواحدة (3 قواعد فقط، بدون كلام مولّد)
  const buildRuleNote = (): string | null => {
    if (!summary || noteDismissed) return null;
    const remainingToday = Number(summary.budget?.remaining_today ?? 0);
    const availableMonth = Number(summary.budget?.available_month ?? 0);
    const dueSoon = summary.installments?.due_soon || [];
    const firstDue = dueSoon[0];
    const pendingMissed = (summary.today_tasks?.items || []).filter(
      (t: any) => t.status !== "completed" && t.scheduled_date < toLocalDateString()
    ).length;

    if (summary.salary?.is_set && remainingToday < 0) {
      return `بمعدل صرفك ده هتوصل ليوم القبض بـ 0. قلّل ${formatMoney(Math.abs(remainingToday), 0)} النهاردة وتبقى سليم.`;
    }
    if (firstDue && summary.salary?.is_set && availableMonth < Number(firstDue.amount || 0)) {
      return `قسط «${firstDue.title}» قرب والرصيد المتاح أقل منه. راجع الأقساط أو قلّل الصرف.`;
    }
    if (pendingMissed > 0) {
      return `عندك ${pendingMissed} مهام فايتة من أيام قبل كده. ابدأ بواحدة منهم النهاردة.`;
    }
    return null;
  };

  const ruleNote = buildRuleNote();
  const remainingToday = Number(summary?.budget?.remaining_today ?? 0);
  const isNegative = Boolean(summary?.budget?.is_negative);
  const dueSoon = summary?.installments?.due_soon || [];

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-32">
      {refreshing && <div className="fixed top-0 left-0 right-0 h-[2px] bg-[#C4FF00] z-50" />}
      <Toast message={toast} />

      {/* 1. الشريط العلوي: النهاردة + التاريخ بدون أي زر إضافي */}
      <AppBar
        title="النهاردة"
        subtitle={undefined}
        action={<DateText date={new Date()} mode="weekday" />}
      />

      <div className="p-4 space-y-3">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[150px]" />
            <Skeleton className="h-[130px]" />
            <Skeleton className="h-[100px]" />
          </div>
        ) : error || !summary ? (
          <ErrorState message="مش قادر أحسب رقم النهاردة" onRetry={() => loadToday(true)} />
        ) : (
          <>
            {/* 2. بطاقة الرقم */}
            {!summary.salary?.is_set ? (
              <Card className="space-y-3">
                <p className="text-[15px] font-bold text-[#FFFFFF]">قولي مرتبك ويوم القبض</p>
                <p className="text-[13px] text-[#9A9A9A]">
                  عشان أحسب لك كل يوم تقدر تصرف كام من غير ما تتزنق آخر الشهر.
                </p>
                <PrimaryButton onClick={() => setSalaryOpen(true)}>ابدأ</PrimaryButton>
              </Card>
            ) : (
              <Card onClick={() => setBreakdownOpen(true)} className="space-y-2.5">
                <span className="text-[11px] font-semibold text-[#9A9A9A] block">
                  {isNegative ? "إنت زايد" : "فاضل لك النهاردة"}
                </span>

                <MoneyText
                  amount={Math.abs(remainingToday)}
                  decimals={0}
                  className={`text-[32px] font-bold ${isNegative ? "text-[#FF2357]" : "text-[#FFFFFF]"}`}
                  currencyClassName="text-[13px] font-semibold text-[#9A9A9A]"
                />

                <div className="space-y-1 text-[11px] font-semibold text-[#9A9A9A] font-display tabular-nums">
                  <p>
                    {isNegative && dueSoon[0] ? (
                      <>
                        تقدر تأجل «{dueSoon[0].title}» أو تقلل الصرف · صرفت النهاردة{" "}
                        <bdi>{formatMoney(summary.expenses?.today_total, 0)}</bdi>
                      </>
                    ) : (
                      <>
                        مسموح <bdi>{formatMoney(summary.budget?.allowed_today, 0)}</bdi> · صرفت النهاردة{" "}
                        <bdi>{formatMoney(summary.expenses?.today_total, 0)}</bdi>
                      </>
                    )}
                  </p>
                  <p>
                    فاضل <bdi>{summary.fiscal_period?.days_remaining}</bdi> أيام على يوم القبض · صرفت{" "}
                    <bdi>{formatMoney(summary.expenses?.fiscal_total, 0)}</bdi> من{" "}
                    <bdi>{formatMoney(summary.salary?.amount, 0)}</bdi>
                  </p>
                </div>

                <ProgressBar
                  percent={summary.budget?.percent_spent ?? 0}
                  color={isNegative ? "#FF2357" : "#C4FF00"}
                />
              </Card>
            )}

            {/* 3. مهمة النهاردة */}
            <TodayTasksCard
              todayTasks={summary.today_tasks || { completed: 0, total: 0, items: [] }}
              hasActiveGoal={Boolean(summary.active_goal)}
              onUpdated={() => loadToday(false)}
              onToast={showToast}
            />

            {/* 4. مستحق قريب */}
            <Card className="space-y-2.5">
              <h2 className="text-[15px] font-bold text-[#FFFFFF]">مستحق قريب</h2>
              {dueSoon.length === 0 ? (
                <p className="text-[13px] text-[#9A9A9A]">مفيش أقساط في الأسبوع الجاي.</p>
              ) : (
                <div className="divide-y divide-[#2A2A2A]">
                  {dueSoon.map((item: any) => (
                    <button
                      key={item.payment_id}
                      type="button"
                      onClick={() => router.push("/money?tab=installments")}
                      className="w-full py-2.5 flex items-center justify-between gap-2 text-right"
                    >
                      <span
                        className={`text-[14px] font-semibold truncate ${
                          item.is_overdue ? "text-[#FF2357]" : "text-[#FFFFFF]"
                        }`}
                      >
                        {item.title}
                      </span>
                      <span
                        className={`text-[12px] font-semibold font-display tabular-nums shrink-0 ${
                          item.is_overdue ? "text-[#FF2357]" : "text-[#9A9A9A]"
                        }`}
                      >
                        <DateText
                          date={item.due_date}
                          mode="relative"
                          className={item.is_overdue ? "text-[#FF2357]" : "text-[#9A9A9A]"}
                        />{" "}
                        · <bdi>{formatMoney(item.amount, 0)}</bdi>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>

            {/* 5. ملاحظة واحدة من 3 قواعد */}
            {ruleNote && (
              <Card className="border-dashed border-[#3A3A3A] flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-[13px] font-bold text-[#FFFFFF]">ملاحظة</p>
                  <p className="text-[12px] text-[#9A9A9A] leading-relaxed">{ruleNote}</p>
                </div>
                <button
                  type="button"
                  onClick={dismissNoteToday}
                  className="min-h-[36px] px-3 rounded-[8px] border border-[#3A3A3A] text-[12px] font-semibold text-[#FFFFFF] shrink-0"
                >
                  تمام
                </button>
              </Card>
            )}

            {/* 6. شريط تفعيل الإشعارات (يظهر بس لو default وفيه قسط خلال 7 أيام) */}
            {showNotifBanner && (
              <Card className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[14px] font-bold text-[#FFFFFF]">فعّل الإشعارات</p>
                  <p className="text-[12px] text-[#9A9A9A]">أفكّرك قبل القسط بيوم.</p>
                </div>
                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="min-h-[40px] px-4 rounded-[12px] bg-[#C4FF00] text-[#050505] text-[13px] font-bold shrink-0"
                >
                  فعّل
                </button>
              </Card>
            )}

            {/* اختصار واضح: النمو ومنصاتك + مراجعتي */}
            <Card className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[14px] font-bold text-[#FFFFFF]">قنواتك والنمو</p>
                  <p className="text-[11px] font-semibold text-[#9A9A9A]">
                    تحليلات يوتيوب وفيسبوك وإنستجرام · خطط المحتوى
                  </p>
                </div>
                <Link
                  href="/review"
                  className="text-[11px] font-bold text-[#9A9A9A] hover:text-[#FFFFFF] shrink-0"
                >
                  مراجعتي ←
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/goals/studio?tab=intelligence"
                  className="min-h-[40px] px-3 rounded-[10px] bg-[#C4FF00]/12 border border-[#C4FF00]/35 text-[12px] font-bold text-[#C4FF00] flex items-center justify-center"
                >
                  تحليلات المنصات
                </Link>
                <Link
                  href="/goals/copilot"
                  className="min-h-[40px] px-3 rounded-[10px] bg-[#191919] border border-[#2E2E2E] text-[12px] font-bold text-[#FFFFFF] flex items-center justify-center"
                >
                  مدير النمو والأفكار
                </Link>
              </div>
            </Card>

            {/* مدخل المساعد الشخصي */}
            <Link href="/assistant" className="block">
              <Card className="flex items-center justify-between gap-3 hover:border-[#C4FF00]">
                <div>
                  <p className="text-[14px] font-bold text-[#FFFFFF]">اسأل المساعد الشخصي</p>
                  <p className="text-[12px] text-[#9A9A9A]">عليا كام النهاردة؟ أو اعملي خطة بالكلام</p>
                </div>
                <span className="text-[12px] font-bold text-[#C4FF00] shrink-0">افتح</span>
              </Card>
            </Link>
          </>
        )}
      </div>

      {/* 7. زر سجّل مصروف الثابت فوق التنقل */}
      <div className="fixed bottom-[76px] left-0 right-0 max-w-md mx-auto px-4 z-30">
        <PrimaryButton onClick={() => setExpenseOpen(true)}>+ سجّل مصروف</PrimaryButton>
      </div>

      <ExpenseSheet
        open={expenseOpen}
        onClose={() => setExpenseOpen(false)}
        onSaved={(msg) => {
          showToast(msg);
          loadToday(false);
        }}
      />

      <SalarySheet
        open={salaryOpen}
        onClose={() => setSalaryOpen(false)}
        initialSalary={summary?.salary?.amount}
        initialDay={summary?.salary?.day}
        onSaved={() => {
          showToast("تم حفظ المرتب");
          loadToday(false);
        }}
      />

      <BudgetBreakdownSheet
        open={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        summary={summary}
      />
    </div>
  );
}
