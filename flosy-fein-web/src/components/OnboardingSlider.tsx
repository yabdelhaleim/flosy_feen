"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Link2, Sparkles, Target, X } from "lucide-react";

interface IntroStep {
  icon: typeof Sparkles;
  eyebrow: string;
  title: string;
  description: string;
}

const INTRO_STEPS: IntroStep[] = [
  {
    icon: Sparkles,
    eyebrow: "١ / ٣",
    title: "كبّر قناتك بخطوات واضحة",
    description: "VANTA بيقولك تنشر إيه، ويفهمك أداء فيديوهاتك بلغة بسيطة، من غير تعقيد.",
  },
  {
    icon: Target,
    eyebrow: "٢ / ٣",
    title: "من فكرة ← عنوان ← فيديو بيتقاس",
    description: "اختار فكرة جاهزة، اختبر عنوانها قبل التصوير، وخد خطوة صغيرة كل يوم.",
  },
  {
    icon: Link2,
    eyebrow: "٣ / ٣",
    title: "اربط قناتك وابدأ فوراً",
    description: "اربط يوتيوب أو فيسبوك أو إنستجرام عشان تظهرلك أرقامك واقتراحاتك الحقيقية.",
  },
];

const SEEN_KEY_V4 = "vanta_seen_onboarding_v4";
const LEGACY_SEEN_KEY = "flosy_seen_onboarding_v3";

export default function OnboardingSlider({
  forceOpen = false,
  onClose,
}: {
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    (window as any).showVantaOnboarding = () => {
      setStepIndex(0);
      setIsOpen(true);
    };
    (window as any).showFlosyOnboarding = (window as any).showVantaOnboarding;

    if (forceOpen) {
      setIsOpen(true);
      return;
    }

    if (pathname?.startsWith("/auth") || pathname?.startsWith("/design")) {
      return;
    }

    const token = typeof window !== "undefined" ? localStorage.getItem("flosy_token") : null;
    if (!token) return;

    const alreadySeen =
      localStorage.getItem(SEEN_KEY_V4) || localStorage.getItem(LEGACY_SEEN_KEY);
    if (!alreadySeen) {
      setIsOpen(true);
    }
  }, [forceOpen, pathname]);

  const finish = () => {
    try {
      localStorage.setItem(SEEN_KEY_V4, "1");
    } catch {
      // ignore storage errors
    }
    setIsOpen(false);
    onClose?.();
  };

  if (!isOpen) return null;

  const step = INTRO_STEPS[stepIndex];
  const Icon = step.icon;
  const isLast = stepIndex === INTRO_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-[100] bg-[#050505] flex flex-col justify-between p-6 max-w-md mx-auto"
      role="dialog"
      aria-modal="true"
      aria-label="تعريف سريع بالتطبيق"
      dir="rtl"
    >
      {/* علوي: عداد الخطوة + تخطي */}
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-bold text-[#C4FF00] font-display">{step.eyebrow}</span>
        <button
          type="button"
          onClick={finish}
          className="min-h-[44px] px-3 rounded-full text-[14px] font-medium text-[#9A9A9A] hover:text-[#FFFFFF] flex items-center gap-1"
        >
          <span>تخطي</span>
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* وسط: مساحة بصرية فخمة */}
      <div className="space-y-6 my-auto py-8">
        <div className="w-20 h-20 rounded-[24px] bg-[#C4FF00] text-[#050505] flex items-center justify-center">
          <Icon className="w-9 h-9 stroke-[2.2]" />
        </div>
        <div className="space-y-3">
          <h2 className="text-[30px] font-bold text-[#FFFFFF] leading-[1.22] tracking-[-0.02em]">
            {step.title}
          </h2>
          <p className="text-[17px] text-[#9A9A9A] leading-relaxed">{step.description}</p>
        </div>
      </div>

      {/* سفلي: المؤشرات والأزرار */}
      <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-2">
          {INTRO_STEPS.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`الشاشة ${idx + 1}`}
              onClick={() => setStepIndex(idx)}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                idx === stepIndex ? "w-10 bg-[#C4FF00]" : "w-3 bg-[#2A2A2A]"
              }`}
            />
          ))}
        </div>

        {isLast ? (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                finish();
                router.push("/account");
              }}
              className="w-full min-h-[54px] px-5 rounded-full bg-[#C4FF00] text-[#050505] text-[16px] font-bold flex items-center justify-between"
            >
              <span>اربط قناتك الآن</span>
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={finish}
              className="w-full min-h-[48px] rounded-full text-[15px] font-semibold text-[#9A9A9A] hover:text-[#FFFFFF]"
            >
              كمّل للرئيسية
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((p) => p - 1)}
                aria-label="السابق"
                className="w-[54px] h-[54px] rounded-full bg-[#141414] text-[#FFFFFF] flex items-center justify-center shrink-0"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setStepIndex((p) => p + 1)}
              className="flex-1 min-h-[54px] px-6 rounded-full bg-[#C4FF00] text-[#050505] text-[16px] font-bold flex items-center justify-between"
            >
              <span>التالي</span>
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
