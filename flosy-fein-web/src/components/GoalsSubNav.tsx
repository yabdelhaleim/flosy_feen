"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Target, Bot, Wrench, Trophy } from "lucide-react";

const NAV_ITEMS = [
  { href: "/goals", label: "مهامي", icon: Target, exact: true },
  { href: "/goals/copilot", label: "مدير النمو", icon: Bot, exact: false },
  { href: "/goals/studio", label: "الأدوات", icon: Wrench, exact: false },
  { href: "/goals/review", label: "المكافآت", icon: Trophy, exact: false },
];

export default function GoalsSubNav() {
  const pathname = usePathname();

  return (
    <div className="grid grid-cols-4 gap-1.5 bg-[#141414] p-1.5 rounded-2xl border border-[#2A2A2A]">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = item.exact
          ? pathname === item.href
          : pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`py-2 px-1 rounded-xl text-[11px] font-black transition-all flex flex-col items-center justify-center gap-1 ${
              active
                ? "bg-[#C4FF00] text-[#050505] shadow-[0_0_14px_rgba(196,255,0,0.25)]"
                : "text-[#9A9A9A] hover:text-white"
            }`}
          >
            <Icon className="w-4 h-4 stroke-[2.3]" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
