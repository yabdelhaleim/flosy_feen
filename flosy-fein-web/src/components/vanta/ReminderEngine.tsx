"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  dispatchBrowserNotification,
  getDueRemindersNow,
  markDailyReminderFired,
  markReminderDone,
  markReminderFired,
  shouldFireDailyReminderNow,
  snoozeReminder,
  type VantaReminder,
} from "@/lib/reminders";
import { BellRing, Check, Clock, X } from "lucide-react";

/**
 * محرّك التذكيرات العام — يعمل بصمت داخل التطبيق:
 * 1. يطلق تنبيه متصفح / PWA عند حلول ميعاد أي فيديو في الخطة (إذا كان الإذن مفعّلاً)
 * 2. يعرض بطاقة تنبيه أنيقة داخل التطبيق حتى لا يفوتك الميعاد أبداً
 * 3. يطلق التذكير اليومي لصناعة المحتوى في الميعاد اللي حددته في «حسابي»
 */
export default function ReminderEngine() {
  const pathname = usePathname();
  const router = useRouter();
  const [activeAlert, setActiveAlert] = useState<VantaReminder | null>(null);

  useEffect(() => {
    if (!pathname) return;
    if (pathname.startsWith("/auth") || pathname.startsWith("/design")) return;

    const checkReminders = async () => {
      // 1. فحص التذكير اليومي لصانع المحتوى
      if (shouldFireDailyReminderNow()) {
        markDailyReminderFired();
        await dispatchBrowserNotification({
          title: "VANTA — وقت قناتك النهاردة",
          body: "دقيقتين بس: افتح خطوتك اليومية أو كمّل الفيديو اللي في خطتك.",
          url: "/",
          tag: "vanta-daily-checkin",
        });
      }

      // 2. فحص مواعيد الفيديوهات والمراجعات المستحقة الآن
      const due = getDueRemindersNow();
      if (due.length === 0) return;

      const first = due[0];
      const slot = first.snoozedUntil || first.notifyAt;
      markReminderFired(first.id, slot);
      setActiveAlert(first);

      await dispatchBrowserNotification({
        title: `VANTA · ${first.title}`,
        body: first.body,
        url: first.href,
        tag: first.id,
      });
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 30000);
    window.addEventListener("vanta-reminders-updated", checkReminders);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("vanta-reminders-updated", checkReminders);
    };
  }, [pathname]);

  if (!activeAlert) return null;

  const isCheckin = activeAlert.kind === "post_checkin";

  return (
    <div
      role="alert"
      className="fixed top-3 left-0 right-0 max-w-md mx-auto z-[70] px-3 animate-rise"
      dir="rtl"
    >
      <div className="vanta-bento-tile bg-[#C4FF00] text-[#050505] p-3.5 shadow-2xl space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#050505] text-[#C4FF00] flex items-center justify-center shrink-0 mt-0.5">
              <BellRing className="w-4 h-4 vanta-pulse-dot" />
            </span>
            <div className="min-w-0">
              <p className="text-[14px] font-bold leading-snug">{activeAlert.title}</p>
              <p className="text-[12px] font-semibold text-[#050505]/80 leading-snug line-clamp-2">
                {activeAlert.body}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="إخفاء التنبيه"
            onClick={() => setActiveAlert(null)}
            className="w-[44px] h-[44px] -m-2 flex items-center justify-center text-[#050505]/70 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => {
              const href = activeAlert.href;
              setActiveAlert(null);
              router.push(href);
            }}
            className="min-h-[44px] rounded-full bg-[#050505] text-[#C4FF00] text-[12px] font-bold"
          >
            افتح الغرفة
          </button>

          {!isCheckin ? (
            <button
              type="button"
              onClick={() => {
                snoozeReminder(activeAlert.id, 60);
                setActiveAlert(null);
              }}
              className="min-h-[44px] rounded-full bg-[#050505]/15 text-[#050505] text-[12px] font-bold flex items-center justify-center gap-1"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>أجّل ساعة</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveAlert(null)}
              className="min-h-[44px] rounded-full bg-[#050505]/15 text-[#050505] text-[12px] font-bold"
            >
              لاحقاً
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!isCheckin) markReminderDone(activeAlert.id);
              setActiveAlert(null);
            }}
            className="min-h-[44px] rounded-full bg-[#050505]/15 text-[#050505] text-[12px] font-bold flex items-center justify-center gap-1"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>تم</span>
          </button>
        </div>
      </div>
    </div>
  );
}
