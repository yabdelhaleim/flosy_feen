"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { installmentApi, getUser } from "@/lib/api";
import { toLocalDateString } from "@/lib/vanta";
import { CalendarCheck, Plus, ArrowRight, Check, Trash2, Calendar, Smartphone } from "lucide-react";

export default function InstallmentsPage() {
  const router = useRouter();
  const [installments, setInstallments] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("upcoming");
  const [loading, setLoading] = useState(true);

  const [showAddModal, setShowAddModal] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"one_time" | "recurring">("recurring");
  const [startDate, setStartDate] = useState("");
  const [totalInstallments, setTotalInstallments] = useState("12");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadInstallments = async () => {
    try {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      setStartDate(toLocalDateString());
      const data = await installmentApi.getAll();
      setInstallments(data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInstallments();
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("action") === "add") setShowAddModal(true);
    }
    const handleQuickOpen = () => setShowAddModal(true);
    window.addEventListener("vanta:open-add-installment", handleQuickOpen);
    return () => window.removeEventListener("vanta:open-add-installment", handleQuickOpen);
  }, []);

  const handleAddInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await installmentApi.create({
        title,
        amount: parseFloat(amount),
        type,
        start_date: startDate,
        total_installments: type === "recurring" ? parseInt(totalInstallments) : undefined,
        description,
      });
      setShowAddModal(false);
      setTitle("");
      setAmount("");
      await loadInstallments();
    } catch (err: any) {
      alert(err.message || "حدث خطأ أثناء إضافة القسط");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkAsPaid = async (installmentId: number, paymentId: number) => {
    try {
      await installmentApi.markAsPaid(installmentId, paymentId);
      await loadInstallments();
    } catch (err: any) {
      alert(err.message || "فشل تسجيل الدفع");
    }
  };

  const handleDeleteInstallment = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا القسط وكل دفعاته؟")) return;
    try {
      await installmentApi.delete(id);
      await loadInstallments();
    } catch (err: any) {
      alert(err.message || "فشل حذف القسط");
    }
  };

  let totalInstallmentsAmount = 0;
  let paidTotal = 0;
  let remainingTotal = 0;
  const tabCounts: Record<string, number> = { upcoming: 0, overdue: 0, paid: 0 };

  installments.forEach((inst) => {
    inst.payments?.forEach((p: any) => {
      const amt = parseFloat(inst.amount);
      totalInstallmentsAmount += amt;
      if (p.status === "paid") paidTotal += amt;
      else remainingTotal += amt;
      if (tabCounts[p.status] !== undefined) {
        tabCounts[p.status]++;
      }
    });
  });

  const visibleInstallments = installments
    .map((inst) => ({
      ...inst,
      filteredPayments: inst.payments?.filter((p: any) => p.status === statusFilter) || [],
    }))
    .filter((inst) => inst.filteredPayments.length > 0);

  return (
    <div className="flex-1 flex flex-col bg-[#050505] text-white min-h-screen pb-28 px-4 pt-5 space-y-4 select-none">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
              INSTALLMENTS
            </p>
            <h1 className="text-xl font-black text-white">الأقساط والالتزامات</h1>
          </div>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="w-10 h-10 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shadow-[0_0_20px_rgba(196,255,0,0.3)] active:scale-95 transition-transform"
        >
          <Plus className="w-5 h-5 stroke-[3]" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <span className="text-[10px] text-[#9A9A9A] font-bold block">الإجمالي</span>
          <span className="text-sm font-black text-white font-display">
            {totalInstallmentsAmount.toLocaleString("en-US")}
          </span>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <span className="text-[10px] text-[#9A9A9A] font-bold block">المدفوعة</span>
          <span className="text-sm font-black text-[#C4FF00] font-display">
            {paidTotal.toLocaleString("en-US")}
          </span>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
          <span className="text-[10px] text-[#9A9A9A] font-bold block">المتبقية</span>
          <span className="text-sm font-black text-rose-400 font-display">
            {remainingTotal.toLocaleString("en-US")}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {[
          { key: "upcoming", label: `القادمة (${tabCounts.upcoming})` },
          { key: "overdue", label: `المتأخرة (${tabCounts.overdue})` },
          { key: "paid", label: `المدفوعة (${tabCounts.paid})` },
        ].map((t) => {
          const active = statusFilter === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setStatusFilter(t.key)}
              className={`py-2.5 rounded-2xl text-xs font-black transition-all border ${
                active
                  ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00]"
                  : "bg-[#141414] text-[#9A9A9A] border-[#2A2A2A] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        {loading ? (
          <p className="text-xs text-center text-[#9A9A9A] py-8 font-bold">جاري التحميل...</p>
        ) : installments.length === 0 ? (
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-8 text-center space-y-3">
            <CalendarCheck className="w-10 h-10 mx-auto text-[#C4FF00]" />
            <h4 className="text-sm font-black text-white">مفيش أقساط مسجلة بعد</h4>
            <p className="text-xs text-[#9A9A9A]">سجل أقساطك الشهرية عشان ننبهك قبل الميعاد</p>
            <button onClick={() => setShowAddModal(true)} className="btn-primary-orange text-xs px-5 py-2.5">
              + تسجيل أول قسط
            </button>
          </div>
        ) : visibleInstallments.length === 0 ? (
          <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-8 text-center space-y-2">
            <CalendarCheck className="w-8 h-8 mx-auto text-[#C4FF00]" />
            <h4 className="text-sm font-black text-white">
              {statusFilter === "overdue"
                ? "ممتاز! مفيش أقساط متأخرة 🎉"
                : statusFilter === "paid"
                  ? "لسه مفيش دفعات مسجلة كمدفوعة"
                  : "مفيش أقساط قادمة حالياً"}
            </h4>
            <p className="text-xs text-[#9A9A9A]">
              اضغط على تبويب آخر بالأسفل أو أضف قسط جديد.
            </p>
          </div>
        ) : (
          visibleInstallments.map((inst) => {
            const filteredPayments = inst.filteredPayments;

            return (
              <div key={inst.id} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#1D1D1D] border border-[#2E2E2E] flex items-center justify-center text-[#C4FF00] shrink-0">
                      <Smartphone className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-white">{inst.title}</h4>
                      <span className="text-xs text-[#9A9A9A] font-semibold">
                        القسط:{" "}
                        <strong className="text-[#C4FF00] font-display">
                          {parseFloat(inst.amount).toLocaleString("en-US")} ج.م
                        </strong>
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteInstallment(inst.id)}
                    className="text-[#666666] hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#242424]">
                  {filteredPayments.map((payment: any) => (
                    <div
                      key={payment.id}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-[#0B0B0B] border border-[#222222]"
                    >
                      <div className="flex items-center gap-1.5 text-xs text-white font-semibold">
                        <Calendar className="w-3.5 h-3.5 text-[#C4FF00]" />
                        <span>{payment.due_date}</span>
                      </div>

                      {payment.status === "paid" ? (
                        <span className="flex items-center gap-1 text-[11px] font-black text-[#C4FF00]">
                          <Check className="w-3.5 h-3.5" /> مدفوع
                        </span>
                      ) : (
                        <button
                          onClick={() => handleMarkAsPaid(inst.id, payment.id)}
                          className="bg-[#C4FF00] text-[#050505] text-xs font-black px-3 py-1.5 rounded-xl flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" /> تم الدفع
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#141414] rounded-3xl max-w-sm w-full p-5 space-y-3.5 border border-[#2E2E2E] shadow-2xl">
            <h3 className="text-sm font-black text-white">إضافة قسط جديد</h3>
            <form onSubmit={handleAddInstallment} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#9A9A9A] mb-1">اسم القسط</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: قسط الموبايل، جمعية"
                  className="clean-input w-full px-3.5 py-2.5 text-sm font-bold"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#9A9A9A] mb-1">قيمة القسط (ج.م)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="clean-input w-full px-3.5 py-2.5 text-base font-black text-[#C4FF00]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType("recurring")}
                  className={`py-2.5 rounded-xl text-xs font-black border ${
                    type === "recurring"
                      ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00]"
                      : "bg-[#0B0B0B] border-[#2E2E2E] text-[#9A9A9A]"
                  }`}
                >
                  متكرر شهرياً
                </button>
                <button
                  type="button"
                  onClick={() => setType("one_time")}
                  className={`py-2.5 rounded-xl text-xs font-black border ${
                    type === "one_time"
                      ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00]"
                      : "bg-[#0B0B0B] border-[#2E2E2E] text-[#9A9A9A]"
                  }`}
                >
                  لمرة واحدة
                </button>
              </div>

              {type === "recurring" && (
                <div>
                  <label className="block text-xs font-bold text-[#9A9A9A] mb-1">عدد الشهور</label>
                  <input
                    type="number"
                    min="2"
                    max="120"
                    required
                    value={totalInstallments}
                    onChange={(e) => setTotalInstallments(e.target.value)}
                    className="clean-input w-full px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#9A9A9A] mb-1">تاريخ أول استحقاق</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button type="submit" disabled={submitting} className="btn-primary-orange flex-1 py-3 text-xs">
                  {submitting ? "جاري الحفظ..." : "حفظ القسط"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] py-3 rounded-2xl text-xs font-bold hover:text-white"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}