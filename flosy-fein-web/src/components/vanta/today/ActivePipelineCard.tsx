"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/**
 * خريطة خط الإنتاج المصغّرة في "النهاردة" — تورّي المستخدم الفيديو الجاي واقف فين
 */
export function ActivePipelineCard({
  savedCount,
  inProgressCount,
  publishedCount,
}: {
  savedCount: number;
  inProgressCount: number;
  publishedCount: number;
}) {
  const stages = [
    { label: "أفكار", count: savedCount, href: "/channel?tab=ideas", highlight: savedCount > 0 },
    { label: "بتجهّز", count: inProgressCount, href: "/channel?tab=ledger", highlight: inProgressCount > 0 },
    { label: "منشورة", count: publishedCount, href: "/channel?tab=ledger", highlight: publishedCount > 0 },
  ];

  return (
    <Link
      href="/videos"
      className="block vanta-bento-tile bg-[#141414] px-4 py-3.5 space-y-2.5 animate-rise stagger-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">خط إنتاج وغرف فيديوهاتك</h2>
          <p className="text-[12px] text-[#9A9A9A]">فكرة ← غرفة تفكير ومعايير ← تصوير</p>
        </div>
        <ChevronLeft className="w-5 h-5 text-[#C4FF00] shrink-0" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {stages.map((st, idx) => (
          <div
            key={st.label}
            className="rounded-[12px] bg-[#050505] px-2.5 py-2 text-center space-y-0.5"
          >
            <bdi
              className={`block text-[18px] font-bold font-display leading-none ${
                st.highlight ? "text-[#C4FF00]" : "text-[#FFFFFF]"
              }`}
            >
              {st.count}
            </bdi>
            <span className="block text-[12px] font-medium text-[#9A9A9A]">
              {idx + 1}. {st.label}
            </span>
          </div>
        ))}
      </div>
    </Link>
  );
}
