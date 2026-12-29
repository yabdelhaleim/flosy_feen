"use client";

import { usePathname } from "next/navigation";

export default function PhoneMockupWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuth = pathname?.startsWith("/auth");

  return (
    <div className="min-h-screen bg-[#020202] flex justify-center selection:bg-[#C4FF00] selection:text-[#050505]">
      <main
        className={`w-full max-w-md min-h-screen flex flex-col relative shadow-2xl bg-[#050505] text-white ${
          isAuth ? "" : "pb-24"
        }`}
        dir="rtl"
      >
        {children}
      </main>
    </div>
  );
}