"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Sparkles, X, Mic, Target, Bot, Wallet } from "lucide-react";

export interface OnboardingSlide {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  description: string;
  stepHint: string;
  visual: "voice" | "goals" | "copilot" | "ready";
  ctaText?: string;
  ctaHref?: string;
}

const DEFAULT_SLIDES: OnboardingSlide[] = [
  {
    id: 1,
    tag: "١. فلوسك تحت السيطرة",
    title: "سجل مصاريفك بالصوت أو الكتابة",
    subtitle: "صافي مرتبك المتاح قدامك لحظة بلحظة",
    description: "قول: «صرفت 80 جنيه أوبر» أو سجل أقساطك القادمة، ومساعد VANTA يحسب المتبقي الحقيقي وينبهك قبل أي قسط.",
    stepHint: "الخطوة الأولى: سجل مرتبك أو أول مصروف",
    visual: "voice",
  },
  {
    id: 2,
    tag: "٢. أهدافك بدون توهان",
    title: "هدفك يتحول لخطة يومية في 30 ثانية",
    subtitle: "هندسة عكسية + حماية السلسلة",
    description: "اكتب هدفك وموعده النهائي، والنظام يوزع مهام صغيرة يومياً—ولو فاتك يوم يعيد توزيعها، ولو تعبان يطلعلك خطوة 5 دقايق.",
    stepHint: "الخطوة الثانية: اختر مجالك وخد خطوة اليوم",
    visual: "goals",
  },
  {
    id: 3,
    tag: "٣. مساعد النمو الشخصي",
    title: "تحليل وأدوات مخصصة لمجالك بدون AI",
    subtitle: "محتوى · برمجة · مذاكرة · بيزنس",
    description: "تحليلات قنوات ومنافسين لصناع المحتوى، ملخص محاضرات وجدول مراجعة (3/7/21) للطلاب، وربط تكاليف الحملة بالمصاريف.",
    stepHint: "الخطوة الثالثة: فعّل مدير النمو مع هدفك",
    visual: "copilot",
  },
  {
    id: 4,
    tag: "جاهز للانطلاق ⚡",
    title: "VANTA — أفضل من الأمس",
    subtitle: "فلوسك وأهدافك في مساعد شخصي واحد",
    description: "كل إنجاز يومي بيديك نقاط XP تستبدلها بمكافآت لنفسك بدون ما تبوظ ميزانية الشهر.",
    stepHint: "ابدأ بأول خطوة الآن",
    visual: "ready",
    ctaText: "أنشئ أول هدف الآن 🎯",
    ctaHref: "/goals/new",
  },
];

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
  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    (window as any).showFlosyOnboarding = () => {
      setCurrentSlide(0);
      setIsOpen(true);
    };

    if (forceOpen) {
      setIsOpen(true);
      return;
    }

    // لا تعطل شاشة تسجيل الدخول أو التسجيل بجولة التعريف — اعرضها بعد دخول المستخدم
    if (pathname?.startsWith("/auth")) {
      return;
    }

    const hasSeen = localStorage.getItem("flosy_seen_onboarding_v3");
    if (!hasSeen) {
      setIsOpen(true);
    }
  }, [forceOpen, pathname]);

  const handleFinish = () => {
    localStorage.setItem("flosy_seen_onboarding_v3", "true");
    setIsOpen(false);
    if (onClose) onClose();
  };

  if (!isOpen) return null;

  const slide = DEFAULT_SLIDES[currentSlide];
  const isLast = currentSlide === DEFAULT_SLIDES.length - 1;

  return (
    <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 select-none animate-fadeIn">
      <div className="w-full max-w-sm bg-[#141414] border border-[#2E2E2E] rounded-[32px] overflow-hidden shadow-2xl flex flex-col relative">
        <div className="flex items-center justify-between px-5 pt-4 pb-2 z-10">
          <span className="text-[11px] font-black px-3 py-1 rounded-full flex items-center gap-1 bg-[#C4FF00]/15 text-[#C4FF00] border border-[#C4FF00]/30">
            <Sparkles className="w-3 h-3" />
            {slide.tag}
          </span>

          <button
            onClick={handleFinish}
            className="text-xs font-bold text-[#9A9A9A] hover:text-white bg-[#1D1D1D] border border-[#2E2E2E] px-3 py-1.5 rounded-full flex items-center gap-1"
          >
            <span>تخطي</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* بطاقة بصرية مميزة لكل خطوة */}
        <div className="px-5 pt-2 pb-1">
          <div className="w-full h-40 bg-[#0B0B0B] border border-[#242424] rounded-2xl flex flex-col items-center justify-center p-4 gap-2 relative overflow-hidden">
            <div className="pointer-events-none absolute -top-6 -right-6 w-24 h-24 rounded-full bg-[#C4FF00]/10 blur-xl" />
            {slide.visual === "voice" && (
              <>
                <div className="w-14 h-14 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shadow-[0_0_24px_rgba(196,255,0,0.3)]">
                  <Mic className="w-7 h-7 stroke-[2.4]" />
                </div>
                <span className="text-[11px] font-bold text-[#C4FF00] bg-[#141414] border border-[#2A2A2A] px-3 py-1 rounded-full">
                  «صرفت 80 جنيه أوبر ومواصلات»
                </span>
              </>
            )}
            {slide.visual === "goals" && (
              <>
                <div className="w-14 h-14 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shadow-[0_0_24px_rgba(196,255,0,0.3)]">
                  <Target className="w-7 h-7 stroke-[2.4]" />
                </div>
                <span className="text-[11px] font-bold text-white bg-[#141414] border border-[#2A2A2A] px-3 py-1 rounded-full">
                  20 ساعة ➔ 30 دقيقة يومياً · وضع 5 دقايق 🔋
                </span>
              </>
            )}
            {slide.visual === "copilot" && (
              <>
                <div className="w-14 h-14 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shadow-[0_0_24px_rgba(196,255,0,0.3)]">
                  <Bot className="w-7 h-7 stroke-[2.4]" />
                </div>
                <span className="text-[11px] font-bold text-[#C4FF00] bg-[#141414] border border-[#2A2A2A] px-3 py-1 rounded-full">
                  طبيب 48 ساعة · ملخص مذاكرة · ربط الميزانية
                </span>
              </>
            )}
            {slide.visual === "ready" && (
              <div className="flex items-center gap-3">
                <Image
                  src="/vanta-logo.jpg"
                  alt="VANTA"
                  width={96}
                  height={96}
                  className="w-20 h-20 rounded-2xl object-cover border border-[#C4FF00]/40"
                  priority
                />
                <div className="text-right">
                  <p className="text-lg font-black text-white font-display">
                    <span className="text-[#C4FF00]">V</span>ANTA
                  </p>
                  <p className="text-[10px] text-[#9A9A9A] font-bold flex items-center gap-1 mt-1">
                    <Wallet className="w-3 h-3 text-[#C4FF00]" />
                    <span>مساعدك للمال والأهداف</span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="px-6 py-3 text-center flex-1 flex flex-col justify-center" dir="rtl">
          <h3 className="text-lg font-black text-white leading-snug mb-1">{slide.title}</h3>
          <p className="text-xs font-extrabold text-[#C4FF00] mb-2">{slide.subtitle}</p>
          <p className="text-xs text-[#9A9A9A] leading-relaxed font-medium">{slide.description}</p>
          <p className="text-[10px] text-[#777777] font-bold mt-2">{slide.stepHint}</p>

          {slide.ctaText && slide.ctaHref && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => {
                  const href = slide.ctaHref!;
                  handleFinish();
                  router.push(href);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-black text-[#C4FF00] bg-[#C4FF00]/10 border border-[#C4FF00]/30 hover:border-[#C4FF00] px-3.5 py-1.5 rounded-xl"
              >
                <span>{slide.ctaText}</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 py-2">
          {DEFAULT_SLIDES.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrentSlide(index)}
              className={`h-2 rounded-full transition-all duration-300 ${
                currentSlide === index ? "w-7 bg-[#C4FF00]" : "w-2 bg-[#2A2A2A]"
              }`}
            />
          ))}
        </div>

        <div className="p-5 pt-2 flex items-center gap-2.5">
          {currentSlide > 0 && (
            <button
              onClick={() => setCurrentSlide((p) => p - 1)}
              className="py-3 px-3.5 rounded-2xl bg-[#1D1D1D] border border-[#2E2E2E] text-white font-bold text-xs flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => (isLast ? handleFinish() : setCurrentSlide((p) => p + 1))}
            className="flex-1 py-3 px-4 rounded-2xl font-black text-xs bg-[#C4FF00] hover:bg-[#D4FF33] text-[#050505] shadow-[0_0_20px_rgba(196,255,0,0.25)] flex items-center justify-center gap-2"
          >
            <span>{isLast ? "ابدأ الآن 🚀" : "التالي"}</span>
            {!isLast && <ChevronLeft className="w-4 h-4 stroke-[3]" />}
          </button>
        </div>
      </div>
    </div>
  );
}
