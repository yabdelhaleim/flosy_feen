"use client";

import { formatMoney } from "@/lib/formatters";
import { ChevronLeft } from "lucide-react";

/**
 * شريط مالي صغير مقسوم أفقياً بموجة لونية جانبية تعبّر عن حالة الميزانية
 */
export function MoneyOneLineCard({
  isSalarySet,
  remainingToday,
  isNegative,
  dueSoonCount,
  onClick,
}: {
  isSalarySet: boolean;
  remainingToday: number;
  isNegative: boolean;
  dueSoonCount: number;
  onClick: () => void;
}) {
  const accentColor = !isSalarySet ? "#2A2A2A" : isNegative ? "#FF2357" : "#00BB7F";

  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full vanta-bento-tile bg-[#141414] min-h-[58px] px-4 py-3 flex items-center justify-between gap-3 text-right animate-rise stagger-4"
    >
      {/* لمسة موجية جانبية في نهاية الكارت (نصف لون ناعم) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 h-full w-[92px]"
        viewBox="0 0 100 60"
        preserveAspectRatio="none"
      >
        <path
          d="M0,0 L72,0 C54,18 92,38 66,60 L0,60 Z"
          fill={accentColor}
          fillOpacity={isSalarySet ? "0.18" : "0.28"}
        />
      </svg>

      <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
        <span
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: accentColor }}
        />
        <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
          {!isSalarySet ? (
            <span className="text-[14px] font-medium text-[#9A9A9A] truncate">
              اضبط مرتبك لمتابعة مصروف اليوم
            </span>
          ) : (
            <>
              <span className="text-[14px] font-medium text-[#9A9A9A]">
                {isNegative ? "زايد النهاردة" : "فاضلك النهاردة"}
              </span>
              <bdi
                className={`text-[16px] font-bold font-display tabular-nums ${
                  isNegative ? "text-[#FF2357]" : "text-[#FFFFFF]"
                }`}
              >
                {formatMoney(Math.abs(remainingToday), 0)} ج.م
              </bdi>
            </>
          )}
          {dueSoonCount > 0 && (
            <span className="text-[12px] font-semibold text-[#F99C00]">
              · <bdi>{dueSoonCount}</bdi> قسط قريب
            </span>
          )}
        </div>
      </div>

      <ChevronLeft className="relative z-10 w-5 h-5 text-[#9A9A9A] shrink-0" />
    </button>
  );
}
