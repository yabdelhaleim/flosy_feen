"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Sparkles, X, ExternalLink } from "lucide-react";

export interface OnboardingSlide {
  id: number;
  tag: string;
  tagType: "feature" | "ad" | "tip";
  title: string;
  subtitle: string;
  description: string;
  image?: string;
  ctaText?: string;
  ctaLink?: string;
}

const DEFAULT_SLIDES: OnboardingSlide[] = [
  {
    id: 1,
    tag: "ميزة حصرية 🎙️",
    tagType: "feature",
    title: "سجل مصاريفك بالصوت في ثواني!",
    subtitle: "كأنك بتسجل فويس نوت لصاحبك",
    description: "قول: «صرفت 50 جنيه قهوة» والتطبيق هيفهم ويسجلها في بند المصروفات لوحده بدون كتابة.",
    image: "/vanta-logo.jpg",
  },
  {
    id: 2,
    tag: "أفضل من الأمس 🎯",
    tagType: "feature",
    title: "حقق أهدافك بالهندسة العكسية!",
    subtitle: "خطة يومية تتأقلم معاك لوحدها",
    description: "اكتب هدفك والموعد النهائي، والنظام يقسمه خطوات يومية—ولو فاتك يوم يعيد التوزيع تلقائياً ومعاه وضع الطاقة المنخفضة.",
    image: "/vanta-logo.jpg",
  },
  {
    id: 3,
    tag: "إعلان وشراكات 🎁",
    tagType: "ad",
    title: "عروض حصرية لمستخدمي VANTA",
    subtitle: "خصومات تصل لـ 30% مع شركائنا",
    description: "استمتع بأقوى العروض الحصرية على المشتريات الشهرية والتقسيط من خلال شبكة شركائنا المعتمدين.",
    image: "/vanta-logo.jpg",
    ctaText: "تفقد العروض الحالية",
    ctaLink: "https://floseyfeen.remotelly1.site",
  },
  {
    id: 4,
    tag: "تحكم كامل ⚡",
    tagType: "tip",
    title: "فلوسك وأهدافك في مكان واحد",
    subtitle: "مصروفات · أقساط · أهداف يومية",
    description: "اعرف المتبقي من مرتبك لحظة بلحظة، والتزم بأهدافك اليومية عشان تبقى دايماً أفضل من الأمس.",
    image: "/vanta-logo.jpg",
  },
];

export default function OnboardingSlider({
  forceOpen = false,
  onClose,
}: {
  forceOpen?: boolean;
  onClose?: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    if (forceOpen) {
      setIsOpen(true);
      return;
    }
    const hasSeen = localStorage.getItem("flosy_seen_onboarding_v3");
    if (!hasSeen) {
      setIsOpen(true);
    }
    (window as any).showFlosyOnboarding = () => {
      setCurrentSlide(0);
      setIsOpen(true);
    };
  }, [forceOpen]);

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

        <div className="px-5 pt-2 pb-1 flex justify-center">
          <div className="w-full h-44 bg-[#0B0B0B] border border-[#242424] rounded-2xl flex items-center justify-center p-3">
            {slide.image && (
              <Image
                src={slide.image}
                alt={slide.title}
                width={180}
                height={180}
                className="max-h-36 w-auto object-contain rounded-xl"
                priority
              />
            )}
          </div>
        </div>

        <div className="px-6 py-3 text-center flex-1 flex flex-col justify-center" dir="rtl">
          <h3 className="text-lg font-black text-white leading-snug mb-1">{slide.title}</h3>
          <p className="text-xs font-extrabold text-[#C4FF00] mb-2">{slide.subtitle}</p>
          <p className="text-xs text-[#9A9A9A] leading-relaxed font-medium">{slide.description}</p>

          {slide.ctaText && slide.ctaLink && (
            <div className="mt-3">
              <a
                href={slide.ctaLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-black text-[#C4FF00] bg-[#C4FF00]/10 border border-[#C4FF00]/30 px-3.5 py-1.5 rounded-xl"
              >
                <span>{slide.ctaText}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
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