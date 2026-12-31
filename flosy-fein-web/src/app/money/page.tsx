"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { expenseApi, getUser, installmentApi, summaryApi } from "@/lib/api";
import { formatMoney, formatWeekdayDate } from "@/lib/formatters";
import { toLocalDateString } from "@/lib/vanta";
import {
  AppBar,
  Card,
  Chip,
  DateInput,
  DateText,
  EmptyState,
  ErrorState,
  FormField,
  ListRow,
  MoneyText,
  PrimaryButton,
  SecondaryButton,
  SegmentedControl,
  Sheet,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";
import { EXPENSE_CATEGORIES, ExpenseSheet } from "@/components/vanta/ExpenseSheet";
import { SalarySheet } from "@/components/vanta/SalarySheet";
import { BudgetBreakdownSheet } from "@/components/vanta/BudgetBreakdownSheet";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { Calendar, Check, ChevronRight, MessageSquare, Mic, Plus, Receipt, Trash2 } from "lucide-react";
import Link from "next/link";

function MoneyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = searchParams.get("tab") === "installments" ? "installments" : "expenses";
  const initialCat = searchParams.get("cat") || "all";

  const [tab, setTab] = useState<"expenses" | "installments">(initialTab);
  const [catFilter, setCatFilter] = useState(initialCat);
  const [instFilter, setInstFilter] = useState<"upcoming" | "overdue" | "paid">("upcoming");
  const [monthOffset, setMonthOffset] = useState<0 | -1>(0);

  const [summary, setSummary] = useState<any>(null);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [installments, setInstallments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [expenseMode, setExpenseMode] = useState<"write" | "voice">("write");
  const [editingExpense, setEditingExpense] = useState<any | null>(null);
  const [selectedExpense, setSelectedExpense] = useState<any | null>(null);
  const [confirmDeleteExpense, setConfirmDeleteExpense] = useState<any | null>(null);

  const [salarySheetOpen, setSalarySheetOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);

  // شيت إضافة قسط
  const [instSheetOpen, setInstSheetOpen] = useState(false);
  const [instTitle, setInstTitle] = useState("");
  const [instAmount, setInstAmount] = useState("");
  const [instType, setInstType] = useState<"recurring" | "one_time">("recurring");
  const [instMonths, setInstMonths] = useState("12");
  const [instStartDate, setInstStartDate] = useState(toLocalDateString());
  const [instError, setInstError] = useState("");
  const [instSaving, setInstSaving] = useState(false);
  const [confirmDeleteInst, setConfirmDeleteInst] = useState<any | null>(null);

  const [toast, setToast] = useState("");
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const getMonthParam = (offset: 0 | -1) => {
    const d = new Date();
    d.setMonth(d.getMonth() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  };

  const syncUrl = (nextTab: string, nextCat: string) => {
    const p = new URLSearchParams();
    p.set("tab", nextTab);
    if (nextCat && nextCat !== "all") p.set("cat", nextCat);
    router.replace(`/money?${p.toString()}`, { scroll: false });
  };

  const loadAll = useCallback(
    async (isInitial = false) => {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      if (isInitial) setLoading(true);
      else setRefreshing(true);
      setError(false);

      try {
        const m = getMonthParam(monthOffset);
        const [sumRes, expRes, instRes] = await Promise.all([
          summaryApi.get(),
          expenseApi.getAll({ month: m }),
          installmentApi.getAll(),
        ]);
        setSummary(sumRes);
        setExpenses(expRes?.expenses || []);
        setInstallments(instRes || []);
      } catch (e) {
        console.error(e);
        setError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [monthOffset, router]
  );

  useEffect(() => {
    loadAll(true);
  }, [loadAll]);

  const handleTabChange = (next: "expenses" | "installments") => {
    setTab(next);
    syncUrl(next, catFilter);
  };

  const handleCatChange = (nextCat: string) => {
    setCatFilter(nextCat);
    syncUrl(tab, nextCat);
  };

  const handleDeleteExpense = async () => {
    if (!confirmDeleteExpense) return;
    try {
      await expenseApi.delete(confirmDeleteExpense.id);
      setConfirmDeleteExpense(null);
      setSelectedExpense(null);
      showToast("تم حذف المصروف");
      loadAll(false);
    } catch (err: any) {
      showToast(err?.message || "تعذر الحذف");
    }
  };

  const handleCreateInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(instAmount);
    if (!instTitle.trim()) {
      setInstError("اكتب اسم القسط");
      return;
    }
    if (!instAmount || Number.isNaN(num) || num < 0.01 || num > 999999999.99) {
      setInstError("المبلغ لازم يكون من 0.01 إلى 999,999,999.99");
      return;
    }
    if (!instStartDate || instStartDate < toLocalDateString()) {
      setInstError("تاريخ الاستحقاق لا يمكن أن يكون في الماضي");
      return;
    }

    setInstSaving(true);
    setInstError("");
    try {
      await installmentApi.create({
        title: instTitle.trim(),
        amount: num,
        type: instType,
        start_date: instStartDate,
        total_installments: instType === "recurring" ? parseInt(instMonths, 10) || 12 : undefined,
      });
      setInstSheetOpen(false);
      setInstTitle("");
      setInstAmount("");
      showToast("تم تسجيل القسط");
      loadAll(false);
    } catch (err: any) {
      setInstError(err?.message || "تعذر حفظ القسط");
    } finally {
      setInstSaving(false);
    }
  };

  const handleMarkPaid = async (instId: number, paymentId: number) => {
    try {
      await installmentApi.markAsPaid(instId, paymentId);
      showToast("تم تسجيل الدفع");
      loadAll(false);
    } catch (err: any) {
      showToast(err?.message || "تعذر تسجيل الدفع");
    }
  };

  const handleDeleteInstallment = async () => {
    if (!confirmDeleteInst) return;
    try {
      await installmentApi.delete(confirmDeleteInst.id);
      setConfirmDeleteInst(null);
      showToast("تم حذف القسط");
      loadAll(false);
    } catch (err: any) {
      showToast(err?.message || "تعذر الحذف");
    }
  };

  // تجميع المصروفات حسب اليوم
  const filteredExpenses = expenses.filter((e) =>
    catFilter === "all" ? true : e.category === catFilter
  );
  const groupedExpenses = filteredExpenses.reduce((acc: Record<string, any[]>, exp) => {
    const key = exp.date || toLocalDateString();
    if (!acc[key]) acc[key] = [];
    acc[key].push(exp);
    return acc;
  }, {});
  const groupedDays = Object.keys(groupedExpenses).sort((a, b) => (a < b ? 1 : -1));

  // حساب أقساط التبويبات
  const visibleInstallments = installments
    .map((inst) => ({
      ...inst,
      filteredPayments: (inst.payments || []).filter((p: any) => p.status === instFilter),
    }))
    .filter((inst) => inst.filteredPayments.length > 0);

  // نسب شريط التوزيع الـ 4
  const sal = Number(summary?.salary?.amount ?? 0);
  const expSum = Number(summary?.expenses?.fiscal_total ?? 0);
  const instSum = Number(summary?.installments?.due_total ?? 0);
  const goalSum = Number(summary?.goal_reserve ?? 0);
  const availSum = Math.max(0, Number(summary?.budget?.available_month ?? 0));
  const denom = Math.max(1, sal, expSum + instSum + goalSum + availSum);

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-32">
      {refreshing && <div className="fixed top-0 left-0 right-0 h-[2px] bg-[#C4FF00] z-50" />}
      <Toast message={toast} />

      <AppBar
        title="المصاريف والميزانية"
        subtitle="أداة شخصية إضافية من حسابي"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSalarySheetOpen(true)}
              className="min-h-[44px] px-2 text-[13px] font-semibold text-[#C4FF00]"
            >
              المرتب
            </button>
            <Link
              href="/account"
              aria-label="رجوع لحسابي"
              className="w-[44px] h-[44px] rounded-full bg-[#141414] flex items-center justify-center text-[#FFFFFF]"
            >
              <ChevronRight className="w-5 h-5" />
            </Link>
          </div>
        }
      />

      <div className="p-4 space-y-3">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[156px]" />
            <Skeleton className="h-[48px]" />
            <Skeleton className="h-[56px]" />
            <Skeleton className="h-[56px]" />
          </div>
        ) : error && !summary ? (
          <ErrorState onRetry={() => loadAll(true)} />
        ) : (
          <>
            {/* 2. بطاقة الملخص */}
            {!summary?.salary?.is_set ? (
              <Card className="space-y-3">
                <p className="text-[15px] font-bold text-[#FFFFFF]">قولي مرتبك ويوم القبض</p>
                <p className="text-[13px] text-[#9A9A9A]">عشان أحسب لك فاضل كام من مرتبك وتقدر تصرف كام.</p>
                <PrimaryButton onClick={() => setSalarySheetOpen(true)}>ابدأ</PrimaryButton>
              </Card>
            ) : (
              <section className="vanta-bento-tile bg-[#141414]">
                <div
                  onClick={() => setBreakdownOpen(true)}
                  className="bg-[#C4FF00] text-[#050505] px-4 pt-4 pb-3 cursor-pointer space-y-0.5"
                >
                  <span className="text-[12px] font-bold text-[#050505]/70 block">فاضل من مرتبك</span>
                  <MoneyText
                    amount={summary.budget?.available_month ?? 0}
                    decimals={0}
                    className={`text-[30px] font-bold ${
                      (summary.budget?.available_month ?? 0) < 0 ? "text-[#FF2357]" : "text-[#050505]"
                    }`}
                    currencyClassName="text-[13px] font-bold text-[#050505]/75"
                  />
                  <p className="text-[12px] font-semibold text-[#050505]/75 font-display tabular-nums">
                    من <bdi>{formatMoney(sal, 0)}</bdi> · يوم القبض <bdi>{summary.salary?.day}</bdi> · فاضل{" "}
                    <bdi>{summary.fiscal_period?.days_remaining}</bdi> أيام
                  </p>
                </div>

                <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />

                <div className="p-4 pt-1 space-y-2.5">
                  {/* شريط توزيع 4 أقسام */}
                  <div className="w-full h-[6px] bg-[#2A2A2A] rounded-[999px] overflow-hidden flex">
                    <div style={{ width: `${(expSum / denom) * 100}%`, backgroundColor: "#8C8C8C" }} />
                    <div style={{ width: `${(instSum / denom) * 100}%`, backgroundColor: "#ADADAD" }} />
                    <div style={{ width: `${(goalSum / denom) * 100}%`, backgroundColor: "#CECECE" }} />
                    <div style={{ width: `${(availSum / denom) * 100}%`, backgroundColor: "#ECECEC" }} />
                  </div>

                  {/* مفتاح الأرقام التفاعلي */}
                  <div className="flex flex-wrap gap-x-2 gap-y-1 text-[12px] font-semibold text-[#9A9A9A] font-display tabular-nums">
                    <span>
                      مصروفات <bdi>{formatMoney(expSum, 0)}</bdi>
                    </span>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => handleTabChange("installments")}
                      className="hover:text-[#C4FF00]"
                    >
                      أقساط <bdi>{formatMoney(instSum, 0)}</bdi>
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => router.push("/plan")}
                      className="hover:text-[#C4FF00]"
                    >
                      محجوز <bdi>{formatMoney(goalSum, 0)}</bdi>
                    </button>
                    <span>·</span>
                    <span className="text-[#FFFFFF]">
                      متاح <bdi>{formatMoney(availSum, 0)}</bdi>
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* 3. التبويبين */}
            <SegmentedControl
              value={tab}
              onChange={handleTabChange}
              options={[
                { value: "expenses", label: "مصروفات" },
                { value: "installments", label: "أقساط" },
              ]}
            />

            {/* محتوى المصروفات */}
            {tab === "expenses" ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 flex-1">
                    <Chip label="الكل" selected={catFilter === "all"} onClick={() => handleCatChange("all")} />
                    {EXPENSE_CATEGORIES.map((c) => (
                      <Chip
                        key={c.id}
                        label={c.label}
                        selected={catFilter === c.id}
                        onClick={() => handleCatChange(c.id)}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setMonthOffset(monthOffset === 0 ? -1 : 0)}
                    className="text-[11px] font-semibold text-[#C4FF00] shrink-0 px-2 py-1"
                  >
                    {monthOffset === 0 ? "الشهر ده" : "الشهر اللي فات"}
                  </button>
                </div>

                {error && expenses.length > 0 && <ErrorState onRetry={() => loadAll(false)} />}

                {filteredExpenses.length === 0 ? (
                  catFilter !== "all" ? (
                    <EmptyState
                      title="مفيش مصروفات في التصنيف ده"
                      description="جرب تصنيف تاني أو اعرض كل المصروفات"
                      actionLabel="شوف الكل"
                      onAction={() => handleCatChange("all")}
                    />
                  ) : (
                    <EmptyState
                      title="لسه مسجلتش حاجة"
                      description="أول ما تسجل مصروف هيظهر هنا متجمع باليوم"
                      actionLabel="سجّل أول مصروف"
                      onAction={() => {
                        setEditingExpense(null);
                        setExpenseSheetOpen(true);
                      }}
                    />
                  )
                ) : (
                  <div className="space-y-3">
                    {groupedDays.map((dayStr) => {
                      const items = groupedExpenses[dayStr];
                      const dayTotal = items.reduce((s, x) => s + Number(x.amount || 0), 0);
                      return (
                        <Card key={dayStr} className="space-y-1">
                          <div className="flex items-center justify-between pb-2 border-b border-[#2A2A2A] text-[11px] font-semibold text-[#9A9A9A]">
                            <span>{formatWeekdayDate(dayStr)}</span>
                            <MoneyText amount={dayTotal} className="text-[11px] font-semibold text-[#9A9A9A]" />
                          </div>
                          <div className="divide-y divide-[#2A2A2A]">
                            {items.map((exp) => {
                              const catLabel =
                                EXPENSE_CATEGORIES.find((c) => c.id === exp.category)?.label || "أخرى";
                              return (
                                <ListRow
                                  key={exp.id}
                                  icon={<Receipt className="w-4 h-4 stroke-[1.75]" />}
                                  title={exp.title}
                                  subtitle={catLabel}
                                  end={<MoneyText amount={exp.amount} />}
                                  onClick={() => setSelectedExpense(exp)}
                                />
                              );
                            })}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* محتوى الأقساط */
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Chip
                    label="القادمة"
                    selected={instFilter === "upcoming"}
                    onClick={() => setInstFilter("upcoming")}
                  />
                  <Chip
                    label="المتأخرة"
                    selected={instFilter === "overdue"}
                    onClick={() => setInstFilter("overdue")}
                  />
                  <Chip
                    label="المدفوعة"
                    selected={instFilter === "paid"}
                    onClick={() => setInstFilter("paid")}
                  />
                </div>

                {visibleInstallments.length === 0 ? (
                  <EmptyState
                    icon={<Calendar className="w-8 h-8 stroke-[1.75]" />}
                    title={
                      instFilter === "overdue"
                        ? "مفيش أقساط متأخرة"
                        : instFilter === "paid"
                          ? "لسه مفيش دفعات مدفوعة"
                          : "مفيش أقساط قادمة"
                    }
                    description="أضف أقساطك الشهرية عشان أحسبها من مرتبك"
                    actionLabel={instFilter === "upcoming" ? "أضف قسط" : undefined}
                    onAction={instFilter === "upcoming" ? () => setInstSheetOpen(true) : undefined}
                  />
                ) : (
                  <div className="space-y-3">
                    {visibleInstallments.map((inst) => (
                      <Card key={inst.id} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-[15px] font-bold text-[#FFFFFF]">{inst.title}</h3>
                            <MoneyText
                              amount={inst.amount}
                              className="text-[13px] font-semibold text-[#C4FF00]"
                            />
                          </div>
                          <button
                            type="button"
                            aria-label={`حذف ${inst.title}`}
                            onClick={() => setConfirmDeleteInst(inst)}
                            className="w-[44px] h-[44px] flex items-center justify-center text-[#9A9A9A] hover:text-[#FF2357]"
                          >
                            <Trash2 className="w-4 h-4 stroke-[1.75]" />
                          </button>
                        </div>

                        <div className="divide-y divide-[#2A2A2A]">
                          {inst.filteredPayments.map((p: any) => (
                            <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                              <div className="space-y-0.5">
                                <DateText date={p.due_date} mode="date" className="text-[13px] text-[#FFFFFF] block" />
                                <DateText date={p.due_date} mode="relative" />
                              </div>

                              <div className="flex items-center gap-2">
                                {p.status === "paid" ? (
                                  <StatusBadge status="paid" label="✓ مدفوع" />
                                ) : (
                                  <>
                                    <StatusBadge
                                      status={p.status === "overdue" ? "overdue" : "upcoming"}
                                      label={p.status === "overdue" ? "متأخر" : "متبقي"}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleMarkPaid(inst.id, p.id)}
                                      className="min-h-[36px] px-3 rounded-[8px] border border-[#C4FF00] text-[#C4FF00] text-[12px] font-bold"
                                    >
                                      سجّل الدفع
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* شريط الإجراء الثابت فوق التنقل (مع زر ميكروفون ظاهر) */}
      <div className="fixed bottom-[80px] left-0 right-0 max-w-md mx-auto px-5 z-30 pointer-events-none flex justify-center">
        {tab === "expenses" ? (
          <div className="pointer-events-auto vanta-glass-dock rounded-[999px] p-1.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpenseMode("write");
                setExpenseSheetOpen(true);
              }}
              className="min-h-[44px] pl-4 pr-3.5 rounded-[999px] bg-[#1D1D1D] hover:bg-[#2A2A2A] text-[#FFFFFF] text-[14px] font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-[#C4FF00] stroke-[2.4]" />
              <span>سجّل مصروف</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setExpenseMode("voice");
                setExpenseSheetOpen(true);
              }}
              aria-label="سجّل مصروف بالصوت"
              title="سجّل مصروف بالصوت"
              className="w-[44px] h-[44px] rounded-[999px] bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0"
            >
              <Mic className="w-[19px] h-[19px] stroke-[2.2]" />
            </button>

            <Link
              href="/assistant"
              aria-label="افتح المساعد الشخصي"
              title="المساعد الشخصي"
              className="w-[44px] h-[44px] rounded-[999px] hover:bg-[#1D1D1D] text-[#FFFFFF] flex items-center justify-center shrink-0"
            >
              <MessageSquare className="w-[19px] h-[19px] stroke-[1.9]" />
            </Link>
          </div>
        ) : (
          <div className="pointer-events-auto w-full">
            <PrimaryButton onClick={() => setInstSheetOpen(true)} className="rounded-full">
              + أضف قسط
            </PrimaryButton>
          </div>
        )}
      </div>

      {/* الشيتات المشتركة */}
      <ExpenseSheet
        open={expenseSheetOpen}
        initialMode={expenseMode}
        onClose={() => setExpenseSheetOpen(false)}
        initialExpense={editingExpense}
        onSaved={(msg) => {
          showToast(msg);
          loadAll(false);
        }}
      />

      <SalarySheet
        open={salarySheetOpen}
        onClose={() => setSalarySheetOpen(false)}
        initialSalary={summary?.salary?.amount}
        initialDay={summary?.salary?.day}
        onSaved={() => {
          showToast("تم تحديث المرتب");
          loadAll(false);
        }}
      />

      <BudgetBreakdownSheet
        open={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        summary={summary}
      />

      {/* شيت تفاصيل المصروف */}
      <Sheet
        open={Boolean(selectedExpense)}
        onClose={() => setSelectedExpense(null)}
        title={selectedExpense?.title || "تفاصيل المصروف"}
      >
        {selectedExpense && (
          <div className="space-y-4">
            <div className="flex items-center justify-between py-2 border-b border-[#2A2A2A]">
              <span className="text-[13px] text-[#9A9A9A]">المبلغ</span>
              <MoneyText amount={selectedExpense.amount} className="text-[18px] font-bold text-[#FFFFFF]" />
            </div>
            <div className="flex items-center justify-between py-2 border-b border-[#2A2A2A]">
              <span className="text-[13px] text-[#9A9A9A]">التاريخ</span>
              <DateText date={selectedExpense.date} mode="weekday" className="text-[13px] text-[#FFFFFF]" />
            </div>
            <div className="space-y-2">
              <PrimaryButton
                onClick={() => {
                  setEditingExpense(selectedExpense);
                  setSelectedExpense(null);
                  setExpenseSheetOpen(true);
                }}
              >
                تعديل
              </PrimaryButton>
              <SecondaryButton
                onClick={() => {
                  setConfirmDeleteExpense(selectedExpense);
                  setSelectedExpense(null);
                }}
                className="border-[#FF2357]/40 text-[#FF2357]"
              >
                حذف المصروف
              </SecondaryButton>
            </div>
          </div>
        )}
      </Sheet>

      {/* شيت تأكيد حذف مصروف */}
      <Sheet
        open={Boolean(confirmDeleteExpense)}
        onClose={() => setConfirmDeleteExpense(null)}
        title="تأكيد الحذف"
      >
        <p className="text-[14px] text-[#9A9A9A]">
          متأكد إنك عايز تحذف «{confirmDeleteExpense?.title}»؟
        </p>
        <div className="space-y-2">
          <PrimaryButton onClick={handleDeleteExpense} className="bg-[#FF2357] text-[#FFFFFF]">
            احذف نهائياً
          </PrimaryButton>
          <SecondaryButton onClick={() => setConfirmDeleteExpense(null)}>إلغاء</SecondaryButton>
        </div>
      </Sheet>

      {/* شيت إضافة قسط */}
      <Sheet open={instSheetOpen} onClose={() => setInstSheetOpen(false)} title="قسط جديد">
        <form onSubmit={handleCreateInstallment} noValidate className="space-y-3">
          <FormField label="اسم القسط" error={instError && !instTitle.trim() ? instError : undefined}>
            <input
              type="text"
              value={instTitle}
              onChange={(e) => setInstTitle(e.target.value)}
              placeholder="مثال: قسط الموبايل"
              className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          <FormField label="قيمة القسط (ج.م)" error={instError && instTitle.trim() ? instError : undefined}>
            <input
              type="text"
              inputMode="decimal"
              value={instAmount}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "" || /^\d*(\.\d{0,2})?$/.test(v)) {
                  setInstAmount(v);
                  if (Number(v) > 999999999.99) {
                    setInstError("الحد الأقصى لقيمة القسط 999,999,999.99 ج.م");
                  } else {
                    setInstError("");
                  }
                }
              }}
              placeholder="0.00"
              dir="ltr"
              className="w-full h-[48px] px-3 bg-transparent text-[16px] font-bold text-[#FFFFFF] text-right outline-none"
            />
          </FormField>

          <SegmentedControl
            value={instType}
            onChange={setInstType}
            options={[
              { value: "recurring", label: "متكرر شهرياً" },
              { value: "one_time", label: "مرة واحدة" },
            ]}
          />

          {instType === "recurring" && (
            <FormField label="عدد الشهور">
              <input
                type="number"
                min={2}
                max={120}
                value={instMonths}
                onChange={(e) => setInstMonths(e.target.value)}
                className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
              />
            </FormField>
          )}

          <FormField label="تاريخ أول استحقاق">
            <DateInput
              min={toLocalDateString()}
              value={instStartDate}
              onChange={setInstStartDate}
              ariaLabel="تاريخ أول استحقاق"
            />
          </FormField>

          <PrimaryButton type="submit" loading={instSaving}>
            حفظ القسط
          </PrimaryButton>
        </form>
      </Sheet>

      {/* شيت تأكيد حذف قسط */}
      <Sheet
        open={Boolean(confirmDeleteInst)}
        onClose={() => setConfirmDeleteInst(null)}
        title="حذف القسط"
      >
        <p className="text-[14px] text-[#9A9A9A]">
          هيتحذف القسط «{confirmDeleteInst?.title}» وكل دفعاته. متأكد؟
        </p>
        <div className="space-y-2">
          <PrimaryButton onClick={handleDeleteInstallment} className="bg-[#FF2357] text-[#FFFFFF]">
            احذف نهائياً
          </PrimaryButton>
          <SecondaryButton onClick={() => setConfirmDeleteInst(null)}>إلغاء</SecondaryButton>
        </div>
      </Sheet>
    </div>
  );
}

export default function MoneyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" />}>
      <MoneyContent />
    </Suspense>
  );
}
