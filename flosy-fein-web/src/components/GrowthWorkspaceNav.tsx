"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, BrainCircuit, Sparkles } from "lucide-react";

export default function GrowthWorkspaceNav({
  activeDomain,
  activeStudioTab,
}: {
  activeDomain?: string | null;
  activeStudioTab?: string | null;
}) {
  const pathname = usePathname();
  const isCopilot = pathname?.startsWith("/goals/copilot");
  const isStudio = pathname?.startsWith("/goals/studio");
  const isIntelligence = isStudio && activeStudioTab === "intelligence";
  const isStudioMain = isStudio && !isIntelligence;

  const studioHref =
    activeDomain === "study"
      ? "/goals/studio?tab=study&domain=study"
      : activeDomain === "content"
        ? "/goals/studio?tab=research&domain=content"
        : "/goals/studio?tab=research";

  const items = [
    {
      href: "/goals/studio?tab=intelligence",
      label: "تحليلات المنصات",
      icon: BrainCircuit,
      active: isIntelligence,
    },
    {
      href: studioHref,
      label: "الأفكار والأدوات",
      icon: Sparkles,
      active: isStudioMain,
    },
    {
      href: "/goals/copilot",
      label: "مدير النمو",
      icon: Bot,
      active: isCopilot,
    },
  ];

  return (
    <nav
      aria-label="مساحة النمو والذكاء"
      className="grid grid-cols-3 gap-1 bg-[#111111] p-1 rounded-[14px] border border-[#242424]"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`min-h-[40px] px-2 rounded-[10px] text-[12px] font-bold flex items-center justify-center gap-1.5 transition-all duration-150 ${
              item.active
                ? "bg-[#C4FF00] text-[#050505] shadow-[0_4px_14px_rgba(196,255,0,0.22)]"
                : "text-[#9A9A9A] hover:text-[#FFFFFF] hover:bg-[#191919]"
            }`}
          >
            <Icon className="w-3.5 h-3.5 stroke-[2.25] shrink-0" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
