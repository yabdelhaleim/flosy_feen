"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart2, Calendar, Home, Target, User } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "النهاردة", icon: Calendar, exact: true },
  { href: "/money", label: "الفلوس", icon: Home, exact: false },
  { href: "/plan", label: "خطتي", icon: Target, matchPrefixes: ["/plan", "/goals"] },
  { href: "/review", label: "مراجعتي", icon: BarChart2, exact: false },
  { href: "/account", label: "حسابي", icon: User, matchPrefixes: ["/account", "/terms", "/privacy"] },
];

export default function BottomNav() {
  const pathname = usePathname();

  if (
    pathname?.startsWith("/auth") ||
    pathname?.startsWith("/design") ||
    pathname?.startsWith("/assistant")
  ) {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto z-40 bg-[#050505] border-t border-[#2A2A2A] pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5 h-[60px] items-center">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : item.matchPrefixes
              ? item.matchPrefixes.some((p) => pathname?.startsWith(p))
              : pathname?.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`h-full flex flex-col items-center justify-center gap-1 transition-colors duration-150 ${
                active ? "text-[#C4FF00]" : "text-[#9A9A9A] hover:text-[#FFFFFF]"
              }`}
            >
              <Icon className="w-5 h-5 stroke-[1.75]" />
              <span className="text-[11px] font-semibold">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
