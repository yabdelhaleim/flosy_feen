"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  CalendarCheck,
  BarChart3,
  Plus,
  Target,
  Mic,
  X,
  Receipt,
} from "lucide-react";

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [showQuickSheet, setShowQuickSheet] = useState(false);

  if (pathname.startsWith("/auth")) return null;

  const isGoals = pathname.startsWith("/goals");
  const isExpenses = pathname === "/expenses";
  const isInstallments = pathname === "/installments";

  const handleQuickAction = () => {
    if (isExpenses) {
      window.dispatchEvent(new CustomEvent("vanta:open-add-expense"));
      return;
    }
    if (isInstallments) {
      window.dispatchEvent(new CustomEvent("vanta:open-add-installment"));
      return;
    }
    if (isGoals) {
      router.push("/goals/new");
      return;
    }
    setShowQuickSheet((prev) => !prev);
  };

  return (
    <>
      {showQuickSheet && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs flex items-end justify-center pb-24 px-4"
          onClick={() => setShowQuickSheet(false)}
        >
          <div
            className="w-full max-w-sm bg-[#141414] border border-[#2E2E2E] rounded-3xl p-4 space-y-2.5 shadow-2xl animate-fadeIn"
            onClick={(e) => e.stopPropagation()}
            dir="rtl"
          >
            <div className="flex items-center justify-between pb-1 border-b border-[#242424]">
              <span className="text-xs font-black text-[#C4FF00]">إضافة سريعة مع المساعد ⚡</span>
              <button
                onClick={() => setShowQuickSheet(false)}
                className="text-[#9A9A9A] hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => {
                setShowQuickSheet(false);
                router.push("/expenses?action=voice");
              }}
              className="w-full p-3 rounded-2xl bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] flex items-center gap-3 text-right"
            >
              <div className="w-9 h-9 rounded-xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
                <Mic className="w-4 h-4 stroke-[2.5]" />
              </div>
              <div>
                <p className="text-xs font-black text-white">سجل مصروف بالصوت أو الكتابة</p>
                <p className="text-[10px] text-[#9A9A9A]">قول «صرفت كذا» أو اكتب المبلغ في ثواني</p>
              </div>
            </button>

            <button
              onClick={() => {
                setShowQuickSheet(false);
                router.push("/goals/new");
              }}
              className="w-full p-3 rounded-2xl bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] flex items-center gap-3 text-right"
            >
              <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] border border-[#C4FF00]/40 text-[#C4FF00] flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-black text-white">ابدأ هدف ذكي جديد</p>
                <p className="text-[10px] text-[#9A9A9A]">تقسيم يومي + تفعيل مدير النمو تلقائياً</p>
              </div>
            </button>

            <button
              onClick={() => {
                setShowQuickSheet(false);
                router.push("/installments?action=add");
              }}
              className="w-full p-3 rounded-2xl bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] flex items-center gap-3 text-right"
            >
              <div className="w-9 h-9 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-white flex items-center justify-center shrink-0">
                <Receipt className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-black text-white">أضف قسط أو التزام شهري</p>
                <p className="text-[10px] text-[#9A9A9A]">نخصمه من حساب المتبقي وننبهك قبل الموعد</p>
              </div>
            </button>
          </div>
        </div>
      )}

      <nav className="fixed bottom-0 left-0 right-0 max-w-md mx-auto px-3 py-2 z-50 bg-[#0A0A0A]/95 backdrop-blur-md border-t border-[#222222] shadow-[0_-4px_20px_rgba(0,0,0,0.75)]">
        <div className="grid grid-cols-5 items-center">
          <Link
            href="/"
            className={`flex flex-col items-center gap-1 py-1.5 transition-colors ${
              pathname === "/" ? "text-[#C4FF00] font-black" : "text-[#888888] hover:text-white font-semibold"
            }`}
          >
            <Home className="w-5 h-5 stroke-[2.2]" />
            <span className="text-[10px]">الرئيسية</span>
          </Link>

          <Link
            href="/goals"
            className={`flex flex-col items-center gap-1 py-1.5 transition-colors ${
              isGoals ? "text-[#C4FF00] font-black" : "text-[#888888] hover:text-white font-semibold"
            }`}
          >
            <Target className="w-5 h-5 stroke-[2.2]" />
            <span className="text-[10px]">أهدافي</span>
          </Link>

          <div className="flex justify-center -mt-6">
            <button
              type="button"
              onClick={handleQuickAction}
              className="w-13 h-13 rounded-full flex items-center justify-center border-4 border-[#0A0A0A] bg-[#C4FF00] text-[#050505] shadow-[0_8px_20px_rgba(196,255,0,0.35)] transition-all transform hover:scale-105 active:scale-95"
              title={isGoals ? "هدف جديد" : "إضافة سريعة"}
            >
              <Plus className={`w-7 h-7 stroke-[2.6] transition-transform ${showQuickSheet ? "rotate-45" : ""}`} />
            </button>
          </div>

          <Link
            href="/expenses"
            className={`flex flex-col items-center gap-1 py-1.5 transition-colors ${
              isExpenses ? "text-[#C4FF00] font-black" : "text-[#888888] hover:text-white font-semibold"
            }`}
          >
            <BarChart3 className="w-5 h-5 stroke-[2.2]" />
            <span className="text-[10px]">المصاريف</span>
          </Link>

          <Link
            href="/installments"
            className={`flex flex-col items-center gap-1 py-1.5 transition-colors ${
              isInstallments ? "text-[#C4FF00] font-black" : "text-[#888888] hover:text-white font-semibold"
            }`}
          >
            <CalendarCheck className="w-5 h-5 stroke-[2.2]" />
            <span className="text-[10px]">الأقساط</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
