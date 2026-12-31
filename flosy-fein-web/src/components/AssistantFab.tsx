"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare } from "lucide-react";

const VISIBLE_PREFIXES = ["/", "/channel", "/plan", "/goals/studio", "/goals/copilot", "/review"];

export default function AssistantFab() {
  const pathname = usePathname();

  if (!pathname) return null;
  if (
    pathname.startsWith("/auth") ||
    pathname.startsWith("/design") ||
    pathname.startsWith("/assistant") ||
    pathname.startsWith("/account") ||
    pathname.startsWith("/money") ||
    pathname.startsWith("/videos/")
  ) {
    return null;
  }

  const isVisible = VISIBLE_PREFIXES.some((p) =>
    p === "/" ? pathname === "/" : pathname.startsWith(p)
  );
  if (!isVisible) return null;

  return (
    <div className="fixed bottom-[82px] left-0 right-0 max-w-md mx-auto z-30 pointer-events-none px-5 flex justify-end">
      <Link
        href="/assistant"
        aria-label="افتح المساعد الشخصي"
        title="المساعد الشخصي"
        className="pointer-events-auto w-[48px] h-[48px] rounded-[999px] vanta-glass-dock border border-[#C4FF00]/45 text-[#C4FF00] flex items-center justify-center hover:bg-[#C4FF00] hover:text-[#050505] transition-colors duration-150"
      >
        <MessageSquare className="w-5 h-5 stroke-[2]" />
      </Link>
    </div>
  );
}
