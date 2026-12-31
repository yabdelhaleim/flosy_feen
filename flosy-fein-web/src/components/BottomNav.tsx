"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Calendar, Clapperboard, Target, TrendingUp, User } from "lucide-react";

/**
 * الشريط السفلي الموحّد — 100% لصانع المحتوى (5 أقسام بدون تشتيت)
 * - النهاردة (/) : طابور التنفيذ اليومي
 * - الفيديوهات (/channel?tab=ideas) : الأفكار + تجهيز العنوان + السجل
 * - قناتي (/channel) : الأداء + النمو والمنافسين
 * - أهدافي (/plan) : الالتزام اليومي + المراجعة + المكافآت
 * - حسابي (/account) : ربط القنوات + الإعدادات + (المصاريف الشخصية لمن يحتاجها)
 */
function BottomNavInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (
    pathname?.startsWith("/auth") ||
    pathname?.startsWith("/design") ||
    pathname?.startsWith("/assistant") ||
    (pathname?.startsWith("/videos/") && pathname !== "/videos")
  ) {
    return null;
  }

  const tab = searchParams.get("tab") || "";
  const isVideosActive =
    pathname?.startsWith("/videos") ||
    (pathname === "/channel" &&
      (tab === "ideas" || tab === "research" || tab === "ledger" || tab === "checker" || tab === "scorer" || tab === "channel"));
  const isChannelActive =
    (pathname === "/channel" && !isVideosActive) ||
    pathname?.startsWith("/goals/studio") ||
    pathname?.startsWith("/goals/copilot");
  const isGoalsActive =
    pathname?.startsWith("/plan") ||
    pathname?.startsWith("/review") ||
    (pathname?.startsWith("/goals") &&
      !pathname?.startsWith("/goals/studio") &&
      !pathname?.startsWith("/goals/copilot"));
  const isAccountActive =
    pathname?.startsWith("/account") ||
    pathname?.startsWith("/money") ||
    pathname?.startsWith("/expenses") ||
    pathname?.startsWith("/installments") ||
    pathname?.startsWith("/terms") ||
    pathname?.startsWith("/privacy");

  const items = [
    { href: "/", label: "النهاردة", icon: Calendar, active: pathname === "/" },
    { href: "/videos", label: "الفيديوهات", icon: Clapperboard, active: isVideosActive },
    { href: "/channel", label: "قناتي", icon: TrendingUp, active: isChannelActive },
    { href: "/plan", label: "أهدافي", icon: Target, active: isGoalsActive },
    { href: "/account", label: "حسابي", icon: User, active: isAccountActive },
  ];

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed bottom-0 left-0 right-0 max-w-md mx-auto z-40 vanta-nav-glass border-t border-[#2A2A2A]/60 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-[66px] items-center px-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors duration-150 ${
                item.active ? "text-[#C4FF00]" : "text-[#9A9A9A] hover:text-[#FFFFFF]"
              }`}
            >
              <span
                className={`w-10 h-7 rounded-[999px] flex items-center justify-center transition-colors duration-200 ${
                  item.active ? "bg-[#C4FF00]/14" : "bg-transparent"
                }`}
              >
                <Icon className={`w-[20px] h-[20px] ${item.active ? "stroke-[2.25]" : "stroke-[1.7]"}`} />
              </span>
              <span className="text-[12px] font-semibold leading-none">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default function BottomNav() {
  return (
    <Suspense fallback={null}>
      <BottomNavInner />
    </Suspense>
  );
}
