"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goalApi, copilotApi, getUser } from "@/lib/api";
import { ArrowRight, Sparkles, Sliders, Wallet, Bot } from "lucide-react";

const PLAYBOOKS = [
  { id: "coding", name: "برمجة وتطوير", icon: "💻" },
  { id: "content", name: "صناعة محتوى", icon: "🎬" },
  { id: "business", name: "بيزنس ومشاريع", icon: "💼" },
  { id: "study", name: "مذاكرة وكورسات", icon: "📚" },
  { id: "fitness", name: "رياضة وصحة", icon: "🏋️" },
  { id: "finance", name: "ادخار واستثمار", icon: "💰" },
];

export default function NewGoalPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("coding");
  const [totalHours, setTotalHours] = useState(20);
  const [dailyMinutes, setDailyMinutes] = useState(45);
  const [targetAmount, setTargetAmount] = useState("");
  const [enableCopilot, setEnableCopilot] = useState(true);
  const [sourceIdentifier, setSourceIdentifier] = useState("");
  const [targetGain, setTargetGain] = useState("1000");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const copilotDomains = ["content", "coding", "business", "study", "finance"];
  const supportsCopilot = copilotDomains.includes(domain);

  const objectiveForDomain = (d: string) => {
    if (d === "content") return "subscribers";
    if (d === "coding") return "commits";
    if (d === "business") return "revenue";
    if (d === "study") return "lessons";
    return "savings";
  };

  const sourceHintForDomain = (d: string) => {
    if (d === "content") return "@handle أو رابط قناة اليوتيوب";
    if (d === "coding") return "اسم المستخدم على GitHub";
    if (d === "business") return "اسم المشروع أو المتجر";
    if (d === "study") return "اسم الكورس أو المادة";
    return "اسم خطة الادخار";
  };

  useEffect(() => {
    if (!getUser()) router.push("/auth/login");
  }, [router]);

  // محاكي "ماذا لو؟" (What-If Simulator)
  const totalMinutes = totalHours * 60;
  const daysNeeded = Math.max(1, Math.ceil(totalMinutes / dailyMinutes));
  const simulatedDeadline = new Date();
  simulatedDeadline.setDate(simulatedDeadline.getDate() + daysNeeded - 1);
  const deadlineStr = simulatedDeadline.toISOString().split("T")[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("اكتب اسم الهدف أولاً");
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
        deadline: deadlineStr,
        target_amount: targetAmount ? parseFloat(targetAmount) : null,
      });

      if (supportsCopilot && enableCopilot) {
        try {
          await copilotApi.createCampaign({
            title: title.trim(),
            domain,
            objective: objectiveForDomain(domain),
            source_identifier: sourceIdentifier.trim() || undefined,
            target_gain: Math.max(1, parseInt(targetGain, 10) || 100),
            duration_days: daysNeeded,
          });
        } catch {
          // الهدف اتعمل بنجاح؛ لو مدير النمو احتاج بيانات إضافية يقدر يكملها من التبويب الثاني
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
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-6 select-none">
      {/* الهيدر */}
      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/goals"
          className="w-10 h-10 rounded-xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
        >
          <ArrowRight className="w-5 h-5" />
        </Link>
        <div>
          <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
            REVERSE ENGINEERING
          </p>
          <h1 className="text-xl font-black">إنشاء هدف ذكي ⚡</h1>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold text-center">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* 1. اسم الهدف */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-4">
          <label className="block text-xs font-bold text-[#888888] mb-2">
            اسم الهدف
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="مثال: إطلاق متجر إلكتروني / تعلم Next.js"
            className="w-full bg-[#050505] border border-[#2A2A2A] focus:border-[#C4FF00] rounded-xl px-4 py-3 text-sm font-bold text-white outline-none"
          />
        </div>

        {/* 2. قوالب المجال */}
        <div>
          <label className="block text-xs font-bold text-[#888888] mb-2.5">
            اختر قالب المجال (Domain Playbook)
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {PLAYBOOKS.map((pb) => {
              const active = domain === pb.id;
              return (
                <button
                  type="button"
                  key={pb.id}
                  onClick={() => setDomain(pb.id)}
                  className={`p-3 rounded-2xl border text-right flex items-center gap-2.5 transition-all ${
                    active
                      ? "bg-[#C4FF00]/10 border-[#C4FF00] text-white"
                      : "bg-[#141414] border-[#2A2A2A] text-[#888888] hover:text-white"
                  }`}
                >
                  <span className="text-xl">{pb.icon}</span>
                  <span className="text-xs font-black">{pb.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {domain === "content" && (
          <Link
            href="/goals/studio"
            className="block bg-[#141414] border border-[#C4FF00]/45 rounded-2xl p-3.5 text-xs font-bold text-white hover:border-[#C4FF00] transition-colors"
          >
            🎬 عايز أفكار جاهزة من أرقام يوتيوب والترند الأول؟{" "}
            <span className="text-[#C4FF00] underline font-black">افتح استوديو المحتوى الذكي</span>
          </Link>
        )}

        {/* 3. محاكي "ماذا لو؟" */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#C4FF00]" />
              <span className="text-xs font-black text-white">محاكي "ماذا لو؟"</span>
            </div>
            <span className="text-[10px] font-bold text-[#C4FF00] uppercase">WHAT-IF SIMULATOR</span>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold mb-1.5">
              <span className="text-[#888888]">إجمالي الساعات المطلوبة للهدف</span>
              <span className="text-white">{totalHours} ساعة</span>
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
            <div className="flex justify-between text-xs font-bold mb-1.5">
              <span className="text-[#888888]">وقتك اليومي للهدف</span>
              <span className="text-[#C4FF00]">{dailyMinutes} دقيقة / يوم</span>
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

          <div className="bg-[#050505] border border-[#2A2A2A] rounded-xl p-3.5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold text-[#888888]">موعد الوصول المتوقع</p>
              <p className="text-base font-black text-white mt-0.5">{deadlineStr}</p>
            </div>
            <div className="text-left">
              <p className="text-[10px] font-bold text-[#888888]">المدة</p>
              <p className="text-base font-black text-[#C4FF00] mt-0.5">{daysNeeded} يوم</p>
            </div>
          </div>
        </div>

        {/* 4. تفعيل مدير النمو مع الهدف تلقائياً */}
        {supportsCopilot && (
          <div className="bg-[#141414] border border-[#C4FF00]/35 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#C4FF00]" />
                <div>
                  <span className="text-xs font-black text-white block">ربط بمدير النمو الذكي</span>
                  <span className="text-[10px] text-[#888888]">يتابع أرقامك ويقترح عليك خطوات تلقائياً</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEnableCopilot(!enableCopilot)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all ${
                  enableCopilot
                    ? "bg-[#C4FF00] text-[#050505]"
                    : "bg-[#1D1D1D] text-[#888888] border border-[#2A2A2A]"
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
                  placeholder={sourceHintForDomain(domain)}
                  className="w-full bg-[#050505] border border-[#2A2A2A] focus:border-[#C4FF00] rounded-xl px-3.5 py-2.5 text-xs font-bold text-white outline-none"
                />
                <input
                  type="number"
                  min={1}
                  value={targetGain}
                  onChange={(e) => setTargetGain(e.target.value)}
                  placeholder="الزيادة المستهدفة (مثال: 1000)"
                  className="w-full bg-[#050505] border border-[#2A2A2A] focus:border-[#C4FF00] rounded-xl px-3.5 py-2.5 text-xs font-bold text-white outline-none"
                />
              </div>
            )}
          </div>
        )}

        {/* 5. ربط مالي اختياري */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Wallet className="w-4 h-4 text-[#C4FF00]" />
            <label className="text-xs font-bold text-[#888888]">
              ربط مالي اختياري (مبلغ مستهدف بالجنيه)
            </label>
          </div>
          <input
            type="number"
            value={targetAmount}
            onChange={(e) => setTargetAmount(e.target.value)}
            placeholder="اختياري: مثلاً 15000"
            className="w-full bg-[#050505] border border-[#2A2A2A] focus:border-[#C4FF00] rounded-xl px-4 py-3 text-sm font-bold text-white outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-[#C4FF00] text-[#050505] py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(196,255,0,0.25)] active:scale-95 transition-transform"
        >
          <Sparkles className="w-4 h-4" />
          <span>{saving ? "جاري التقسيم الذكي..." : "إنشاء وتقسيم الهدف تلقائياً 🚀"}</span>
        </button>
      </form>
    </div>
  );
}