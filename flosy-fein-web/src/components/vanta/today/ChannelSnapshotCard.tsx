"use client";

import Link from "next/link";
import { formatNumber } from "@/lib/formatters";
import { ArrowUpLeft, Eye, Layers } from "lucide-react";

/**
 * كارتين صغيرين بنظام Bento مقسومين بموجة لونية ناعمة ومتحركة
 * بدلاً من كارت واحد طويل وهادئ.
 */
export function ChannelSnapshotCard({
  connectedCount,
  totalViews,
  totalPosts,
  activePlatformNames,
}: {
  connectedCount: number;
  totalViews: number;
  totalPosts: number;
  activePlatformNames: string[];
}) {
  return (
    <div className="grid grid-cols-2 gap-3 animate-rise stagger-2">
      {/* كارت 1: المشاهدات — نص علوي داكن + موجة فسفورية خفيفة سفلية */}
      <Link
        href="/channel"
        className="vanta-bento-tile bg-[#141414] flex flex-col justify-between min-h-[126px]"
      >
        <div className="p-3.5 pb-1 space-y-2 relative z-10">
          <div className="flex items-center justify-between text-[#9A9A9A]">
            <Eye className="w-4 h-4 text-[#C4FF00]" />
            <ArrowUpLeft className="w-4 h-4" />
          </div>
          <div>
            <bdi
              dir="ltr"
              className="block text-[24px] font-bold font-display tabular-nums leading-none text-[#FFFFFF]"
            >
              {connectedCount === 0 ? "—" : formatNumber(totalViews)}
            </bdi>
            <span className="block text-[12px] font-medium text-[#9A9A9A] mt-1">
              {connectedCount === 0 ? "غير مربوط" : "مشاهدة مسجلة"}
            </span>
          </div>
        </div>

        {/* فاصل موجي سفلي متحرك */}
        <div className="relative h-[28px] w-full overflow-hidden mt-1" aria-hidden="true">
          <svg
            className="vanta-wave-track-slow absolute bottom-0 left-0 h-[28px]"
            viewBox="0 0 1200 60"
            preserveAspectRatio="none"
          >
            <path
              d="M0,30 C160,55 320,8 480,30 C640,52 800,8 960,30 C1080,46 1140,20 1200,30 L1200,60 L0,60 Z"
              fill="#C4FF00"
              fillOpacity="0.16"
            />
          </svg>
          <svg
            className="vanta-wave-track absolute bottom-0 left-0 h-[22px]"
            viewBox="0 0 1200 60"
            preserveAspectRatio="none"
          >
            <path
              d="M0,28 C150,4 300,52 450,28 C600,4 750,52 900,28 C1050,4 1130,38 1200,28 L1200,60 L0,60 Z"
              fill="#C4FF00"
              fillOpacity="0.28"
            />
          </svg>
        </div>
      </Link>

      {/* كارت 2: المنشورات والمنصات — مقسوم نص ونص لوني (#1D1D1D / #141414) بموجة ناعمة */}
      <Link
        href="/channel"
        className="vanta-bento-tile bg-[#1D1D1D] flex flex-col justify-between min-h-[126px]"
      >
        <div className="p-3.5 pb-2 relative z-10 flex items-center justify-between">
          <Layers className="w-4 h-4 text-[#FFFFFF]" />
          <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#9A9A9A]">
            <span
              className={`w-2 h-2 rounded-full ${
                connectedCount > 0 ? "bg-[#00BB7F] vanta-pulse-dot" : "bg-[#666666]"
              }`}
            />
            <span>{connectedCount > 0 ? `${connectedCount} مربوط` : "ابدأ"}</span>
          </span>
        </div>

        {/* فاصل موجي ناعم يقسم الكارت لونياً */}
        <div className="relative h-[16px] w-full overflow-hidden -mb-[1px]" aria-hidden="true">
          <svg
            className="vanta-wave-track absolute bottom-0 left-0 h-[16px]"
            viewBox="0 0 1200 40"
            preserveAspectRatio="none"
          >
            <path
              d="M0,20 C150,40 300,0 450,20 C600,40 750,0 900,20 C1050,40 1125,10 1200,20 L1200,40 L0,40 Z"
              fill="#141414"
            />
          </svg>
        </div>

        <div className="bg-[#141414] px-3.5 pb-3.5 pt-1 space-y-0.5">
          <bdi
            dir="ltr"
            className="block text-[24px] font-bold font-display tabular-nums leading-none text-[#FFFFFF]"
          >
            {connectedCount === 0 ? "0" : formatNumber(totalPosts)}
          </bdi>
          <span className="block text-[12px] font-medium text-[#9A9A9A] truncate">
            {activePlatformNames.length > 0 ? activePlatformNames.join(" · ") : "منشور متابع"}
          </span>
        </div>
      </Link>
    </div>
  );
}
