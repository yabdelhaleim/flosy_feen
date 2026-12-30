"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";

interface VersionInfo {
  version: string;
  versionCode: number;
  apk_url: string;
  notes?: string;
}

export default function AppUpdateBanner() {
  const [apkUpdate, setApkUpdate] = useState<VersionInfo | null>(null);
  const [swReadyToReload, setSwReadyToReload] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // 1. مراقبة تحديثات الـ Service Worker لتحديث الواجهة فوراً
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (!reg) return;
        reg.update().catch(() => {});
        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              setSwReadyToReload(true);
            }
          });
        });
      });
    }

    // 2. فحص توفر نسخة APK جديدة على أجهزة أندرويد
    const isAndroid = /Android/i.test(navigator.userAgent);
    if (!isAndroid) return;

    fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VersionInfo | null) => {
        if (!data || !data.versionCode) return;
        const acknowledgedCode = parseInt(
          localStorage.getItem("vanta_ack_version_code") || "0",
          10
        );
        if (data.versionCode > acknowledgedCode) {
          setApkUpdate(data);
        }
      })
      .catch(() => {});
  }, []);

  const handleDismissApk = () => {
    if (apkUpdate) {
      localStorage.setItem("vanta_ack_version_code", String(apkUpdate.versionCode));
    }
    setApkUpdate(null);
  };

  if (swReadyToReload) {
    return (
      <div className="fixed top-3 left-3 right-3 max-w-md mx-auto z-[90] bg-[#141414] border border-[#C4FF00] rounded-2xl p-3 shadow-[0_8px_30px_rgba(196,255,0,0.2)] flex items-center justify-between gap-3 animate-fadeIn">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
            <RefreshCw className="w-4 h-4 animate-spin" />
          </div>
          <div>
            <p className="text-xs font-black text-white">تحديث جديد متاح لـ VANTA ⚡</p>
            <p className="text-[10px] text-[#9A9A9A]">اضغط لتطبيق التحسينات الجديدة فوراً</p>
          </div>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="bg-[#C4FF00] text-[#050505] px-3 py-1.5 rounded-xl text-xs font-black shrink-0"
        >
          تحديث
        </button>
      </div>
    );
  }

  if (!apkUpdate) return null;

  return (
    <div className="fixed top-3 left-3 right-3 max-w-md mx-auto z-[90] bg-[#141414] border border-[#C4FF00] rounded-2xl p-3.5 shadow-[0_8px_30px_rgba(196,255,0,0.22)] space-y-2.5 animate-fadeIn">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
            <Download className="w-4 h-4 stroke-[2.5]" />
          </div>
          <div>
            <p className="text-xs font-black text-white">
              تحديث جديد (VANTA v{apkUpdate.version}) 🚀
            </p>
            <p className="text-[11px] text-[#9A9A9A] leading-snug mt-0.5">
              {apkUpdate.notes || "يتوفر إصدار أحدث من التطبيق"}
            </p>
          </div>
        </div>

        <button
          onClick={handleDismissApk}
          className="text-[#777777] hover:text-white p-1"
          title="إغلاق"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <a
          href={apkUpdate.apk_url}
          onClick={handleDismissApk}
          className="flex-1 bg-[#C4FF00] text-[#050505] py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>تحديث مباشر الآن</span>
        </a>
        <button
          onClick={handleDismissApk}
          className="px-3.5 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] text-xs font-bold"
        >
          لاحقاً
        </button>
      </div>
    </div>
  );
}
