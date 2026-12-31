"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Link2, Sparkles, Zap } from "lucide-react";

/**
 * بطاقة صغيرة مقسومة نصين بموجة SVG متحركة سلسة:
 * - النصف العلوي: أخضر فسفوري صافي (#C4FF00) بنص أسود عالي التباين
 * - فاصل موجي مزدوج متحرك (Parallax)
 * - النصف السفلي: أسود عميق (#141414) بوصف مختصر وزر إجراء مدمج
 */
export function CreatorNextStepCard({
  connectedCount,
  coachHeadline,
  coachActionTitle,
  coachPriorityFocus,
  pendingMatchesCount,
}: {
  connectedCount: number;
  coachHeadline?: string | null;
  coachActionTitle?: string | null;
  coachPriorityFocus?: string | null;
  pendingMatchesCount: number;
}) {
  const router = useRouter();

  let eyebrow = "خطوتك النهاردة";
  let title = "اختار فكرة الفيديو الجاي";
  let description = "جهّز فكرة وعنوان قوي في ثواني";
  let ctaLabel = "الأفكار";
  let targetHref = "/channel?tab=ideas";
  let Icon = Sparkles;

  if (connectedCount === 0) {
    eyebrow = "ابدأ من هنا";
    title = "اربط قناتك عشان نبدأ صح";
    description = "يوتيوب أو فيسبوك أو إنستجرام";
    ctaLabel = "ربط";
    targetHref = "/account#connect";
    Icon = Link2;
  } else if (coachActionTitle || coachHeadline) {
    eyebrow = "أهم خطوة لقناتك";
    title = coachActionTitle || coachHeadline || title;
    description = coachPriorityFocus || "توصية اليوم من مدير النمو";
    ctaLabel = "نفّذ";
    targetHref = "/channel?tab=growth";
    Icon = Zap;
  } else if (pendingMatchesCount > 0) {
    eyebrow = "مراجعة سريعة";
    title = `أكّد ${pendingMatchesCount} فيديو منشور`;
    description = "عشان نقيس نتيجته بعد أسبوع";
    ctaLabel = "مراجعة";
    targetHref = "/channel?tab=ledger";
    Icon = Zap;
  }

  return (
    <section
      onClick={() => router.push(targetHref)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && router.push(targetHref)}
      className="vanta-bento-tile bg-[#141414] cursor-pointer animate-rise stagger-1"
    >
      {/* النصف العلوي: فسفوري */}
      <div className="bg-[#C4FF00] text-[#050505] px-4 pt-4 pb-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#050505]/75">
            <Icon className="w-3.5 h-3.5 stroke-[2.4]" />
            <span>{eyebrow}</span>
          </span>
          <span className="w-2 h-2 rounded-full bg-[#050505] vanta-pulse-dot" />
        </div>
        <h2 className="text-[19px] font-bold leading-[1.28] tracking-[-0.015em] line-clamp-2">
          {title}
        </h2>
      </div>

      {/* الفاصل الموجي المتحرك المزدوج (Seamless Parallax) */}
      <div className="relative h-[26px] w-full bg-[#C4FF00] overflow-hidden -mt-[1px]" aria-hidden="true">
        <svg
          className="vanta-wave-track-slow absolute bottom-0 left-0 h-[26px]"
          viewBox="0 0 1200 60"
          preserveAspectRatio="none"
        >
          <path
            d="M0,32 C150,58 300,6 450,32 C600,58 750,6 900,32 C1050,58 1125,18 1200,32 L1200,60 L0,60 Z"
            fill="#141414"
            fillOpacity="0.32"
          />
        </svg>
        <svg
          className="vanta-wave-track absolute bottom-0 left-0 h-[24px]"
          viewBox="0 0 1200 60"
          preserveAspectRatio="none"
        >
          <path
            d="M0,26 C120,56 260,0 400,26 C540,52 680,4 820,26 C960,48 1080,10 1200,26 L1200,60 L0,60 Z"
            fill="#141414"
          />
        </svg>
      </div>

      {/* النصف السفلي: أسود عميق مع وصف قصير وزر مدمج */}
      <div className="bg-[#141414] px-4 pt-1 pb-3.5 flex items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-[#9A9A9A] truncate flex-1">{description}</p>
        <span className="min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold inline-flex items-center gap-1.5 shrink-0">
          <span>{ctaLabel}</span>
          <ArrowLeft className="w-4 h-4 stroke-[2.4]" />
        </span>
      </div>
    </section>
  );
}
