"use client";

import Link from "next/link";
import { MessageSquare, Mic, Plus } from "lucide-react";

/**
 * شريط عائم واحد ناعم يجمع: تسجيل مصروف + تسجيل بالصوت + المساعد الشخصي
 * بدلاً من تكدّس 3 أشرطة وأزرار متزاحمة فوق الشريط السفلي.
 */
export function ExpenseQuickBar({
  onOpenWrite,
  onOpenVoice,
}: {
  onOpenWrite: () => void;
  onOpenVoice: () => void;
}) {
  return (
    <div className="fixed bottom-[80px] left-0 right-0 max-w-md mx-auto px-5 z-30 pointer-events-none flex justify-center">
      <div className="pointer-events-auto vanta-glass-dock rounded-[999px] p-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenWrite}
          className="min-h-[44px] pl-4 pr-3.5 rounded-[999px] bg-[#1D1D1D] hover:bg-[#2A2A2A] text-[#FFFFFF] text-[14px] font-semibold flex items-center gap-1.5 transition-colors duration-150"
        >
          <Plus className="w-4 h-4 text-[#C4FF00] stroke-[2.4]" />
          <span>مصروف</span>
        </button>

        <button
          type="button"
          onClick={onOpenVoice}
          aria-label="سجّل مصروف بالصوت"
          title="سجّل مصروف بالصوت"
          className="w-[44px] h-[44px] rounded-[999px] bg-[#C4FF00] text-[#050505] hover:opacity-90 flex items-center justify-center shrink-0 transition-opacity duration-150"
        >
          <Mic className="w-[19px] h-[19px] stroke-[2.2]" />
        </button>

        <Link
          href="/assistant"
          aria-label="افتح المساعد الشخصي"
          title="المساعد الشخصي"
          className="w-[44px] h-[44px] rounded-[999px] bg-transparent hover:bg-[#1D1D1D] text-[#FFFFFF] flex items-center justify-center shrink-0 transition-colors duration-150"
        >
          <MessageSquare className="w-[19px] h-[19px] stroke-[1.9]" />
        </Link>
      </div>
    </div>
  );
}
