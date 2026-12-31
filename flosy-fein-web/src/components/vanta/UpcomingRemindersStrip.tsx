"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  formatRelativeReminderTime,
  getActiveReminders,
  markReminderDone,
  type VantaReminder,
} from "@/lib/reminders";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { BellRing, Check, ChevronLeft, Plus } from "lucide-react";

/**
 * شريط المواعيد والتذكيرات القادمة — يُستخدم في «النهاردة» و«الفيديوهات»
 */
export function UpcomingRemindersStrip({
  maxItems = 2,
  onAddNew,
  onlyUrgent = false,
}: {
  maxItems?: number;
  onAddNew?: () => void;
  onlyUrgent?: boolean;
}) {
  const [items, setItems] = useState<VantaReminder[]>([]);

  useEffect(() => {
    const refresh = () => {
      const all = getActiveReminders(10);
      if (onlyUrgent) {
        const endOfDay = new Date();
        endOfDay.setHours(23, 59, 59, 999);
        setItems(
          all.filter((r) => new Date(r.targetAt).getTime() <= endOfDay.getTime()).slice(0, maxItems)
        );
      } else {
        setItems(all.slice(0, maxItems));
      }
    };
    refresh();
    window.addEventListener("vanta-reminders-updated", refresh);
    const id = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("vanta-reminders-updated", refresh);
      window.clearInterval(id);
    };
  }, [maxItems, onlyUrgent]);

  if (items.length === 0 && !onAddNew) return null;

  return (
    <section className="vanta-bento-tile bg-[#141414] animate-rise">
      <div className="bg-[#1D1D1D] px-4 pt-3 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BellRing className="w-4 h-4 text-[#C4FF00] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[14px] font-bold text-[#FFFFFF] truncate">
              {onlyUrgent ? "مواعيد فيديوهاتك النهاردة" : "تذكيرات ومواعيد الفيديوهات"}
            </h2>
          </div>
        </div>
        {onAddNew && (
          <button
            type="button"
            onClick={onAddNew}
            className="min-h-[36px] px-3 rounded-full bg-[#C4FF00]/15 text-[#C4FF00] text-[12px] font-bold flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>تذكير</span>
          </button>
        )}
      </div>

      <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={12} />

      <div className="p-3 pt-1 space-y-2">
        {items.length === 0 ? (
          <p className="text-[12px] text-[#9A9A9A] px-1 py-1">
            مفيش مواعيد مجدولة لسه — اضغط «+ تذكير» أو حدد ميعاد من جوه أي غرفة فيديو.
          </p>
        ) : (
          items.map((rem) => {
            const isOverdue = new Date(rem.targetAt).getTime() < Date.now();
            const isCheckin = rem.kind === "post_checkin";
            return (
              <div
                key={rem.id}
                className="rounded-[12px] bg-[#050505] px-3 py-2 flex items-center justify-between gap-2"
              >
                <Link href={rem.href} className="min-w-0 flex-1 space-y-0.5 py-0.5">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[12px] font-bold ${
                        isOverdue ? "text-[#F99C00]" : "text-[#C4FF00]"
                      }`}
                    >
                      {formatRelativeReminderTime(rem.targetAt)}
                    </span>
                    <span className="text-[12px] text-[#666666]">·</span>
                    <span className="text-[12px] text-[#9A9A9A] truncate">{rem.title}</span>
                  </div>
                  <p className="text-[13px] font-bold text-[#FFFFFF] truncate">{rem.body}</p>
                </Link>

                <div className="flex items-center gap-1 shrink-0">
                  {!isCheckin && (
                    <button
                      type="button"
                      aria-label="تعليم التذكير كمنتهي"
                      onClick={() => markReminderDone(rem.id)}
                      className="min-w-[40px] min-h-[40px] rounded-full bg-[#141414] text-[#00BB7F] flex items-center justify-center"
                    >
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  )}
                  <Link
                    href={rem.href}
                    aria-label="فتح الفيديو"
                    className="min-w-[36px] min-h-[40px] flex items-center justify-center text-[#9A9A9A]"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
