"use client";

import { useEffect, useState } from "react";
import {
  LEAD_OPTIONS,
  SCHEDULE_KIND_LABELS,
  downloadVideoCalendarIcs,
  loadReminderSettings,
  syncVideoScheduleReminder,
  toLocalDateISO,
  type LeadMinutes,
  type VideoSchedule,
} from "@/lib/reminders";
import { type VideoWorkspace } from "@/lib/videoWorkspace";
import { Badge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { Bell, BellRing, CalendarPlus } from "lucide-react";

/**
 * بطاقة جدولة الفيديو والتذكير بالتنبيهات داخل غرفة الفيديو
 * + تصدير .ics لتقويم الموبايل عشان يرن حتى لو التطبيق مقفول تماماً
 */
export function VideoScheduleCard({
  ws,
  onChange,
  onToast,
  compact = false,
}: {
  ws: VideoWorkspace;
  onChange: (next: VideoWorkspace) => void;
  onToast: (msg: string) => void;
  compact?: boolean;
}) {
  const defaultLead = loadReminderSettings().defaultLeadMinutes;
  const schedule: VideoSchedule = ws.schedule || {
    kind: "film",
    date: toLocalDateISO(),
    time: "19:00",
    leadMinutes: defaultLead,
    enabled: false,
  };

  const [perm, setPerm] = useState<NotificationPermission | "unsupported">("default");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPerm("Notification" in window ? Notification.permission : "unsupported");
    }
  }, []);

  const updateSchedule = (patch: Partial<VideoSchedule>, msg?: string) => {
    const nextSchedule: VideoSchedule = { ...schedule, ...patch };
    const nextWs: VideoWorkspace = { ...ws, schedule: nextSchedule };
    onChange(nextWs);
    syncVideoScheduleReminder(nextWs, nextSchedule);
    if (msg) onToast(msg);
  };

  const handleRequestPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      onToast("المتصفح مش بيدعم الإشعارات — استخدم زر تقويم الموبايل تحت");
      return;
    }
    const res = await Notification.requestPermission();
    setPerm(res);
    if (res === "granted") onToast("اتفعّلت التنبيهات — هنفكّرك في ميعاد الفيديو!");
  };

  const handleAddToCalendar = () => {
    const ok = downloadVideoCalendarIcs(ws, { ...schedule, enabled: true });
    if (ok) {
      onToast("اتحمّل ملف الميعاد — افتحه لإضافته في تقويم موبايلك كمنبّه مضمون");
    }
  };

  const content = (
    <div className="space-y-3">
      {/* نوع الميعاد */}
      <div className="grid grid-cols-3 gap-1.5">
        {(["film", "edit", "publish"] as const).map((k) => {
          const active = schedule.kind === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => updateSchedule({ kind: k })}
              className={`min-h-[44px] rounded-full text-[13px] font-bold transition-colors ${
                active ? "bg-[#C4FF00] text-[#050505]" : "bg-[#050505] text-[#9A9A9A]"
              }`}
            >
              {SCHEDULE_KIND_LABELS[k]}
            </button>
          );
        })}
      </div>

      {/* التاريخ والوقت */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <label className="text-[12px] text-[#9A9A9A] block">اليوم</label>
          <input
            type="date"
            value={schedule.date}
            onChange={(e) => updateSchedule({ date: e.target.value })}
            className="clean-input w-full min-h-[44px] px-3 text-[13px] font-display"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[12px] text-[#9A9A9A] block">الساعة</label>
          <input
            type="time"
            value={schedule.time}
            onChange={(e) => updateSchedule({ time: e.target.value })}
            className="clean-input w-full min-h-[44px] px-3 text-[13px] font-display"
          />
        </div>
      </div>

      {/* موعد التنبيه */}
      <div className="space-y-1.5">
        <label className="text-[12px] text-[#9A9A9A] block">فكّرني امتى؟</label>
        <div className="grid grid-cols-4 gap-1.5">
          {LEAD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateSchedule({ leadMinutes: opt.value as LeadMinutes })}
              className={`min-h-[44px] px-1 rounded-full text-[12px] font-bold transition-colors ${
                schedule.leadMinutes === opt.value
                  ? "bg-[#1D1D1D] border border-[#C4FF00] text-[#C4FF00]"
                  : "bg-[#050505] text-[#9A9A9A] border border-transparent"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* تفعيل التنبيه */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => {
            const nextEnabled = !schedule.enabled;
            updateSchedule(
              { enabled: nextEnabled },
              nextEnabled
                ? `اتظبط تذكير ${SCHEDULE_KIND_LABELS[schedule.kind]} الفيديو!`
                : "اتلغى التذكير"
            );
            if (nextEnabled && perm === "default") {
              handleRequestPermission();
            }
          }}
          className={`min-h-[44px] px-3 rounded-full text-[13px] font-bold flex items-center justify-center gap-1.5 ${
            schedule.enabled
              ? "bg-[#C4FF00] text-[#050505]"
              : "bg-[#1D1D1D] border border-[#C4FF00]/50 text-[#C4FF00]"
          }`}
        >
          {schedule.enabled ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
          <span>{schedule.enabled ? "التذكير شغّال" : "فعّل التذكير"}</span>
        </button>

        <button
          type="button"
          onClick={handleAddToCalendar}
          className="min-h-[44px] px-3 rounded-full bg-[#050505] border border-[#2A2A2A] text-[#FFFFFF] text-[12px] font-bold flex items-center justify-center gap-1.5"
        >
          <CalendarPlus className="w-4 h-4 text-[#C4FF00]" />
          <span>تقويم الموبايل</span>
        </button>
      </div>

      {schedule.enabled && perm !== "granted" && perm !== "unsupported" && (
        <button
          type="button"
          onClick={handleRequestPermission}
          className="w-full min-h-[44px] rounded-[12px] bg-[#F99C00]/15 text-[#F99C00] text-[12px] font-bold px-3"
        >
          {perm === "denied"
            ? "إشعارات المتصفح مقفولة — افتحها من قفل العنوان أو استخدم تقويم الموبايل"
            : "اضغط هنا للسماح بإشعارات المتصفح عشان يظهرلك التنبيه"}
        </button>
      )}
    </div>
  );

  if (compact) return content;

  return (
    <section className="vanta-bento-tile bg-[#141414]">
      <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BellRing className="w-4 h-4 text-[#C4FF00] shrink-0" />
          <div>
            <h3 className="text-[15px] font-bold text-[#FFFFFF]">ميعاد الفيديو والتذكير</h3>
            <p className="text-[12px] text-[#9A9A9A]">
              تنبيه داخل التطبيق + ملف تقويم يرّن حتى لو التطبيق مقفول
            </p>
          </div>
        </div>
        <Badge tone={schedule.enabled ? "emerald" : "neutral"}>
          {schedule.enabled ? "مجدول" : "اختياري"}
        </Badge>
      </div>
      <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />
      <div className="p-4 pt-1">{content}</div>
    </section>
  );
}
