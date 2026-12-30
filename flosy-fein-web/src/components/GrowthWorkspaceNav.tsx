"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, Wrench } from "lucide-react";

export default function GrowthWorkspaceNav({ activeDomain }: { activeDomain?: string | null }) {
  const pathname = usePathname();
  const isStudio = pathname?.startsWith("/goals/studio");

  const studioHref =
    activeDomain === "study"
      ? "/goals/studio?tab=study&domain=study"
      : activeDomain === "content"
        ? "/goals/studio?tab=research&domain=content"
        : "/goals/studio";

  return (
    <div className="grid grid-cols-2 gap-1.5 bg-[#0B0B0B] p-1 rounded-2xl border border-[#242424]">
      <Link
        href="/goals/copilot"
        className={`py-2 px-3 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all ${
          !isStudio ? "bg-[#1D1D1D] text-[#C4FF00] border border-[#C4FF00]/40" : "text-[#888888] hover:text-white"
        }`}
      >
        <Bot className="w-3.5 h-3.5" />
        <span>لوحة مدير النمو</span>
      </Link>

      <Link
        href={studioHref}
        className={`py-2 px-3 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition-all ${
          isStudio ? "bg-[#1D1D1D] text-[#C4FF00] border border-[#C4FF00]/40" : "text-[#888888] hover:text-white"
        }`}
      >
        <Wrench className="w-3.5 h-3.5" />
        <span>الأدوات الذكية</span>
      </Link>
    </div>
  );
}
