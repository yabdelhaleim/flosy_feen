"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copilotApi, getUser, goalApi } from "@/lib/api";
import { formatDateArabic } from "@/lib/formatters";
import { DOMAIN_LIST, getDomainMeta, toLocalDateString } from "@/lib/vanta";
import { AppBar, FormField, PrimaryButton, Toast } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { ArrowRight, Bot, Sliders, Sparkles, Wallet } from "lucide-react";

/**
 * المسار الموحد الوحيد لإنشاء هدف جديد (/plan/new)
 */
export default function NewPlanPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState<string>("content");
  const [totalHours, setTotalHours] = useState(20);
  const [dailyMinutes, setDailyMinutes] = useState(45);
  const [targetAmount, setTargetAmount] = useState("");
  const [enableCopilot, setEnableCopilot] = useState(true);
  const [sourceIdentifier, setSourceIdentifier] = useState("");
  const [targetGain, setTargetGain] = useState("1000");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!getUser()) router.push("/auth/login");
  }, [router]);

  const domainMeta = getDomainMeta(domain);
  const daysNeeded = Math.max(1, Math.ceil((totalHours * 60) / Math.max(15, dailyMinutes)));
  const simulatedDeadline = new Date();
  simulatedDeadline.setDate(simulatedDeadline.getDate() + daysNeeded - 1);
  const deadlineStr = toLocalDateString(simulatedDeadline);

  const handleSelectDomain = (newDomainId: string) => {
    setDomain(newDomainId);
    const meta = getDomainMeta(newDomainId);
    if (meta.defaultGain) setTargetGain(meta.defaultGain);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("اكتب اسم الهدف الأول أو اختار المثال الجاهز");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await goalApi.create({
        title: title.trim(),
        domain,
        total_hours: totalHours,
        daily_minutes: dailyMinutes,
        start_date: toLocalDateString(),
        deadline: deadlineStr,
        target_amount: targetAmount ? parseFloat(targetAmount) : null,
      });

      if (domainMeta.supportsCopilot && enableCopilot) {
        try {
          await copilotApi.createCampaign({
            title: title.trim(),
            domain,
            objective: domainMeta.defaultObjective || "savings",
            source_identifier: sourceIdentifier.trim() || undefined,
            target_gain: Math.max(1, parseInt(targetGain, 10) || 100),
            duration_days: Math.max(7, daysNeeded),
          });
        } catch {
          // الهدف اتعمل بالفعل، ومتابعة النمو اختيارية
        }
      }

      setToast("تم إنشاء هدفك وتقسيمه لخطوات يومية");
      router.push("/plan");
    } catch (err: any) {
      setError(err?.message || "تعذر إنشاء الهدف — جرّب تاني");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar
        title="هدف جديد"
        subtitle="جهّز خطتك اليومية في ثواني"
        action={
          <Link
            href="/plan"
            aria-label="رجوع"
            className="w-[44px] h-[44px] rounded-full bg-[#141414] flex items-center justify-center text-[#FFFFFF]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
        }
      />
      <Toast message={toast} />

      <form onSubmit={handleSubmit} className="px-4 pt-3 space-y-3.5">
        {error && (
          <div className="vanta-tonal-card p-3.5 border-r-2 border-[#FF2357] text-[#FF2357] text-[14px] font-semibold">
            {error}
          </div>
        )}

        {/* 1. المجال */}
        <section className="vanta-bento-tile bg-[#141414]">
          <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5">
            <h2 className="text-[15px] font-bold text-[#FFFFFF]">١. اختار مجالك</h2>
          </div>
          <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={12} />
          <div className="p-4 pt-1 grid grid-cols-2 gap-2">
            {DOMAIN_LIST.map((d) => {
              const active = domain === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleSelectDomain(d.id)}
                  className={`min-h-[48px] px-3 rounded-[14px] text-right text-[14px] font-bold transition-colors ${
                    active ? "bg-[#C4FF00] text-[#050505]" : "bg-[#050505] text-[#9A9A9A]"
                  }`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. اسم الهدف */}
        <section className="vanta-tonal-card p-4 space-y-2.5">
          <FormField label="٢. اسم الهدف">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError("");
              }}
              placeholder={domainMeta.presetTitle}
              className="w-full min-h-[48px] px-3 bg-transparent text-[16px] text-[#FFFFFF] outline-none"
            />
          </FormField>
          <button
            type="button"
            onClick={() => setTitle(domainMeta.presetTitle)}
            className="min-h-[44px] px-3.5 rounded-full bg-[#1D1D1D] text-[12px] font-bold text-[#C4FF00] inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>استخدم: {domainMeta.presetTitle}</span>
          </button>
        </section>

        {/* 3. محاكي الوقت */}
        <section className="vanta-bento-tile bg-[#141414]">
          <div className="bg-[#C4FF00] text-[#050505] px-4 py-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-[15px] font-bold">
              <Sliders className="w-4 h-4" />
              <span>٣. وقتك اليومي</span>
            </span>
            <span className="text-[13px] font-bold font-display">
              تخلص {formatDateArabic(deadlineStr)} ({daysNeeded} يوم)
            </span>
          </div>
          <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />
          <div className="p-4 pt-1 space-y-4">
            <div>
              <div className="flex justify-between text-[13px] mb-1.5">
                <span className="text-[#9A9A9A]">إجمالي الساعات</span>
                <bdi className="font-bold text-[#FFFFFF]">{totalHours} ساعة</bdi>
              </div>
              <input
                type="range"
                min={2}
                max={200}
                value={totalHours}
                onChange={(e) => setTotalHours(Number(e.target.value))}
                className="w-full accent-[#C4FF00]"
              />
            </div>

            <div>
              <div className="flex justify-between text-[13px] mb-1.5">
                <span className="text-[#9A9A9A]">الوقت كل يوم</span>
                <bdi className="font-bold text-[#C4FF00]">{dailyMinutes} دقيقة</bdi>
              </div>
              <input
                type="range"
                min={15}
                max={180}
                step={15}
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value))}
                className="w-full accent-[#C4FF00]"
              />
            </div>
          </div>
        </section>

        {/* 4. ربط اختياري بمدير النمو والفلوس */}
        <section className="vanta-tonal-card p-4 space-y-3">
          {domainMeta.supportsCopilot && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-[14px] font-bold text-[#FFFFFF]">
                  <Bot className="w-4 h-4 text-[#C4FF00]" />
                  <span>تابع التقدّم في «قناتي»</span>
                </span>
                <button
                  type="button"
                  onClick={() => setEnableCopilot(!enableCopilot)}
                  className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold ${
                    enableCopilot ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#9A9A9A]"
                  }`}
                >
                  {enableCopilot ? "مفعّل" : "مقفول"}
                </button>
              </div>
              {enableCopilot && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={sourceIdentifier}
                    onChange={(e) => setSourceIdentifier(e.target.value)}
                    placeholder={domainMeta.sourcePlaceholder || "مصدر المتابعة"}
                    className="clean-input min-h-[44px] px-3 text-[13px]"
                  />
                  <input
                    type="number"
                    min={1}
                    value={targetGain}
                    onChange={(e) => setTargetGain(e.target.value)}
                    placeholder="الزيادة المستهدفة"
                    className="clean-input min-h-[44px] px-3 text-[14px] font-bold text-[#C4FF00]"
                  />
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-[#2A2A2A]/70 space-y-2">
            <span className="flex items-center gap-2 text-[13px] font-semibold text-[#9A9A9A]">
              <Wallet className="w-4 h-4 text-[#C4FF00]" />
              <span>مبلغ مالي للهدف (اختياري — ج.م)</span>
            </span>
            <input
              type="number"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="مثال: 15000"
              className="clean-input w-full min-h-[46px] px-3.5 text-[15px]"
            />
          </div>
        </section>

        <PrimaryButton type="submit" loading={saving} className="rounded-full min-h-[52px]">
          احفظ وابدأ خطتك
        </PrimaryButton>

        <Link
          href="/assistant"
          className="block w-full min-h-[44px] text-center leading-[44px] text-[14px] font-semibold text-[#9A9A9A] hover:text-[#C4FF00]"
        >
          أو اعملي خطتي بالكلام مع المساعد
        </Link>
      </form>
    </div>
  );
}
