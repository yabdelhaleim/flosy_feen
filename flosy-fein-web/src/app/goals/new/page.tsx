"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goalApi, copilotApi, getUser } from "@/lib/api";
import { DOMAIN_LIST, getDomainMeta, toLocalDateString } from "@/lib/vanta";
import { ArrowRight, Sparkles, Sliders, Wallet, Bot, CheckCircle2 } from "lucide-react";

export default function NewGoalPage() {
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

  useEffect(() => {
    if (!getUser()) router.push("/auth/login");
  }, [router]);

  const domainMeta = getDomainMeta(domain);

  const handleSelectDomain = (newDomainId: string) => {
    setDomain(newDomainId);
    const meta = getDomainMeta(newDomainId);
    if (meta.defaultGain) {
      setTargetGain(meta.defaultGain);
    }
  };

  // محاكي "ماذا لو؟" (What-If Simulator) بالتاريخ المحلي الصحيح
  const totalMinutes = totalHours * 60;
  const daysNeeded = Math.max(1, Math.ceil(totalMinutes / dailyMinutes));
  const simulatedDeadline = new Date();
  simulatedDeadline.setDate(simulatedDeadline.getDate() + daysNeeded - 1);
  const deadlineStr = toLocalDateString(simulatedDeadline);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("اكتب اسم الهدف أولاً أو اضغط على المقترح السريع");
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
          // الهدف اتعمل بنجاح؛ يمكن استكمال إعدادات الحملة لاحقاً من مدير النمو
        }
      }

      router.push("/goals");
    } catch (err: any) {
      setError(err?.message || "حدث خطأ أثناء إنشاء الهدف");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-5 select-none">
      {/* الهيدر */}
      <div className="flex items-center gap-3 mb-5">
        <Link
          href="/goals"
          className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
        >
          <ArrowRight className="w-5 h-5" />
        </Link>
        <div>
          <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
            SMART GOAL WIZARD
          </p>
          <h1 className="text-xl font-black">ابدأ هدف ذكي في 30 ثانية ⚡</h1>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold text-center">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. اختر مجالك أولاً ليضبط المساعد كل شيء تلقائياً */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-white">١. اختر مجالك (يجهز الأدوات والخطة)</label>
            <span className="text-[10px] font-bold text-[#C4FF00]">{domainMeta.icon} {domainMeta.shortLabel}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DOMAIN_LIST.map((pb) => {
              const active = domain === pb.id;
              return (
                <button
                  type="button"
                  key={pb.id}
                  onClick={() => handleSelectDomain(pb.id)}
                  className={`p-3 rounded-2xl border text-right flex items-center gap-2 transition-all ${
                    active
                      ? "bg-[#C4FF00]/12 border-[#C4FF00] text-white"
                      : "bg-[#0B0B0B] border-[#242424] text-[#9A9A9A] hover:text-white"
                  }`}
                >
                  <span className="text-lg">{pb.icon}</span>
                  <span className="text-xs font-black">{pb.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. اسم الهدف + مقترح سريع بضغطة واحدة */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
          <label className="block text-xs font-black text-white">
            ٢. اسم الهدف
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`مثال: ${domainMeta.presetTitle}`}
            className="clean-input w-full px-4 py-3 text-sm font-bold"
          />
          <button
            type="button"
            onClick={() => setTitle(domainMeta.presetTitle)}
            className="text-[11px] font-bold text-[#C4FF00] bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] px-3 py-1.5 rounded-full inline-flex items-center gap-1"
          >
            <span>✨ استخدم مثالاً جاهزاً: {domainMeta.presetTitle}</span>
          </button>
        </div>

        {/* 3. محاكي "ماذا لو؟" */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#C4FF00]" />
              <span className="text-xs font-black text-white">٣. وقتك اليومي وموعد الوصول</span>
            </div>
            <span className="text-[10px] font-bold text-[#C4FF00] font-display">{daysNeeded} يوم</span>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold mb-1">
              <span className="text-[#9A9A9A]">إجمالي الساعات للهدف</span>
              <span className="text-white font-display">{totalHours} ساعة</span>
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
            <div className="flex justify-between text-xs font-bold mb-1">
              <span className="text-[#9A9A9A]">التزامك اليومي</span>
              <span className="text-[#C4FF00] font-display">{dailyMinutes} دقيقة / يوم</span>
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

          <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-[#9A9A9A]">الموعد المتوقع للانتهاء</p>
              <p className="text-sm font-black text-white font-display mt-0.5">{deadlineStr}</p>
            </div>
            <span className="text-[11px] font-black text-[#C4FF00]">
              خطوات يومية تلقائية ✅
            </span>
          </div>
        </div>

        {/* 4. تفعيل مدير النمو مع الهدف تلقائياً */}
        {domainMeta.supportsCopilot && (
          <div className="bg-[#141414] border border-[#C4FF00]/35 rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#C4FF00]" />
                <div>
                  <span className="text-xs font-black text-white block">تشغيل مدير النمو الذكي مع الهدف</span>
                  <span className="text-[10px] text-[#9A9A9A]">يتابع أرقامك ويقترح عليك أفكار مجالك</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEnableCopilot(!enableCopilot)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all ${
                  enableCopilot
                    ? "bg-[#C4FF00] text-[#050505]"
                    : "bg-[#0B0B0B] text-[#888888] border border-[#2A2A2A]"
                }`}
              >
                {enableCopilot ? "مفعّل ✓" : "تفعيل"}
              </button>
            </div>

            {enableCopilot && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <input
                  type="text"
                  value={sourceIdentifier}
                  onChange={(e) => setSourceIdentifier(e.target.value)}
                  placeholder={domainMeta.sourcePlaceholder || "مصدر التتبع (اختياري)"}
                  className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
                />
                <input
                  type="number"
                  min={1}
                  value={targetGain}
                  onChange={(e) => setTargetGain(e.target.value)}
                  placeholder="الزيادة المستهدفة (مثال: 1000)"
                  className="clean-input w-full px-3.5 py-2.5 text-xs font-black text-[#C4FF00]"
                />
              </div>
            )}
          </div>
        )}

        {/* 5. ربط مالي اختياري */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-4 h-4 text-[#C4FF00]" />
            <label className="text-xs font-bold text-[#9A9A9A]">
              مبلغ مالي مستهدف مرتبط بالهدف (اختياري — ج.م)
            </label>
          </div>
          <input
            type="number"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            placeholder="مثال: 15000 (لحساب خطة الادخار من مرتبك)"
            className="clean-input w-full px-4 py-2.5 text-sm font-bold"
          />
        </div>

        {/* ملخص ما سيتم تجهيزه */}
        <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 flex flex-wrap gap-3 justify-center text-[10px] font-bold text-[#9A9A9A]">
          <span className="flex items-center gap-1 text-white">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#C4FF00]" /> تقسيم خطوات يومية
          </span>
          {domainMeta.supportsCopilot && enableCopilot && (
            <span className="flex items-center gap-1 text-white">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#C4FF00]" /> فتح مدير النمو والأدوات
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-primary-orange w-full py-3.5 text-sm flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>{saving ? "جاري تجهيز خطتك..." : "ابدأ الهدف والخطة الآن 🚀"}</span>
        </button>
      </form>
    </div>
  );
}
