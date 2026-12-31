"use client";

export type ChannelTab = "performance" | "ideas" | "checker" | "growth";

const STEPS: { id: ChannelTab; num: string; label: string; guide: string }[] = [
  {
    id: "performance",
    num: "١",
    label: "الأداء",
    guide: "افهم إيه اللي نجح وإيه اللي واقع — ومن أي فيديو تقدر تبدأ فكرة أو تحسّن عنوانه.",
  },
  {
    id: "ideas",
    num: "٢",
    label: "الأفكار",
    guide: "اكتب موضوعك عشان نطلعلك خطط جاهزة، واحفظ أو اختبر عنوان أي فكرة.",
  },
  {
    id: "checker",
    num: "٣",
    label: "التجهيز",
    guide: "اختبر قوة عنوان الفيديو قبل التصوير، أو افحص قناة منافس وتابعها.",
  },
  {
    id: "growth",
    num: "٤",
    label: "النمو",
    guide: "راقب هدف نمو قناتك ومنافسيك وتوصية النهاردة في مكان واحد.",
  },
];

/**
 * شريط خطوات متسلسل (1 → 2 → 3 → 4) يوضح للمستخدم ترتيب الشغل ودور كل خطوة فوراً
 */
export function PipelineStepper({
  activeTab,
  onSelect,
}: {
  activeTab: ChannelTab;
  onSelect: (tab: ChannelTab) => void;
}) {
  const current = STEPS.find((s) => s.id === activeTab) || STEPS[0];

  return (
    <div className="space-y-2.5">
      <nav
        aria-label="خطوات شغل القناة"
        className="grid grid-cols-4 gap-1 bg-[#141414] p-1 rounded-full"
      >
        {STEPS.map((step) => {
          const active = step.id === activeTab;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => onSelect(step.id)}
              className={`min-h-[44px] px-1 rounded-full text-[12px] font-bold flex items-center justify-center gap-1 transition-colors ${
                active ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A] hover:text-[#FFFFFF]"
              }`}
            >
              <span className="font-display">{step.num}.</span>
              <span className="truncate">{step.label}</span>
            </button>
          );
        })}
      </nav>

      <p className="text-[13px] text-[#9A9A9A] leading-relaxed px-1">
        {current.guide}
      </p>
    </div>
  );
}
