import { loadWorkspaces, type VideoWorkspace } from "@/lib/videoWorkspace";

export type ReminderKind = "video_film" | "video_edit" | "video_publish" | "post_checkin" | "custom";
export type LeadMinutes = 0 | 15 | 60 | 1440;

export interface VideoSchedule {
  kind: "film" | "edit" | "publish";
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  leadMinutes: LeadMinutes;
  enabled: boolean;
}

export interface VantaReminder {
  id: string;
  title: string;
  body: string;
  kind: ReminderKind;
  targetAt: string; // ISO string of the actual event time
  notifyAt: string; // ISO string when notification should fire (targetAt - lead)
  leadMinutes: LeadMinutes;
  href: string;
  videoId?: string;
  done: boolean;
  snoozedUntil?: string;
  createdAt: string;
}

export interface ReminderSettings {
  dailyEnabled: boolean;
  dailyTime: string; // HH:MM
  defaultLeadMinutes: LeadMinutes;
  postPublishAlerts: boolean;
}

const REMINDERS_KEY = "vanta_reminders_v1";
const SETTINGS_KEY = "vanta_reminder_settings_v1";
const FIRED_KEY = "vanta_reminders_fired_v1";
const DAILY_FIRED_KEY = "vanta_daily_reminder_fired_v1";

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  dailyEnabled: true,
  dailyTime: "19:00",
  defaultLeadMinutes: 60,
  postPublishAlerts: true,
};

export const LEAD_OPTIONS: { value: LeadMinutes; label: string }[] = [
  { value: 0, label: "وقت الميعاد" },
  { value: 15, label: "قبل 15 د" },
  { value: 60, label: "قبل ساعة" },
  { value: 1440, label: "قبل يوم" },
];

export const SCHEDULE_KIND_LABELS: Record<"film" | "edit" | "publish", string> = {
  film: "تصوير",
  edit: "مونتاج",
  publish: "نشر",
};

function notifyStoreChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("vanta-reminders-updated"));
  }
}

export function loadReminderSettings(): ReminderSettings {
  if (typeof window === "undefined") return DEFAULT_REMINDER_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_REMINDER_SETTINGS;
    return { ...DEFAULT_REMINDER_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_REMINDER_SETTINGS;
  }
}

export function saveReminderSettings(patch: Partial<ReminderSettings>): ReminderSettings {
  const next = { ...loadReminderSettings(), ...patch };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    notifyStoreChanged();
  }
  return next;
}

export function loadReminders(): VantaReminder[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(REMINDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReminders(list: VantaReminder[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMINDERS_KEY, JSON.stringify(list));
    notifyStoreChanged();
  } catch {
    // ignore quota errors
  }
}

function loadFiredMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(FIRED_KEY) || "{}");
  } catch {
    return {};
  }
}

export function markReminderFired(id: string, slot: string): void {
  if (typeof window === "undefined") return;
  const map = loadFiredMap();
  map[id] = slot;
  window.localStorage.setItem(FIRED_KEY, JSON.stringify(map));
}

export function wasReminderFired(id: string, slot: string): boolean {
  return loadFiredMap()[id] === slot;
}

export function clearReminderFired(id: string): void {
  if (typeof window === "undefined") return;
  const map = loadFiredMap();
  if (map[id]) {
    delete map[id];
    window.localStorage.setItem(FIRED_KEY, JSON.stringify(map));
  }
}

export function toLocalDateISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function combineDateTime(dateStr: string, timeStr: string): Date | null {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

/**
 * مزامنة تذكير غرفة الفيديو تلقائياً عند ضبط/تغيير الميعاد
 */
export function syncVideoScheduleReminder(ws: VideoWorkspace, schedule?: VideoSchedule): void {
  const current = loadReminders().filter((r) => !(r.videoId === ws.id && r.kind.startsWith("video_")));
  if (!schedule || !schedule.enabled || !schedule.date || !schedule.time) {
    saveReminders(current);
    return;
  }

  const target = combineDateTime(schedule.date, schedule.time);
  if (!target) {
    saveReminders(current);
    return;
  }

  const notify = new Date(target.getTime() - schedule.leadMinutes * 60 * 1000);
  const kindLabel = SCHEDULE_KIND_LABELS[schedule.kind];
  const videoTitle = ws.approvedTitle || ws.name || "فيديو جديد";
  const reminderId = `rem_vid_${ws.id}`;
  clearReminderFired(reminderId);

  const rem: VantaReminder = {
    id: reminderId,
    title: `ميعاد ${kindLabel} الفيديو`,
    body: `${videoTitle} — ${formatRelativeReminderTime(target)}`,
    kind:
      schedule.kind === "film"
        ? "video_film"
        : schedule.kind === "edit"
          ? "video_edit"
          : "video_publish",
    targetAt: target.toISOString(),
    notifyAt: notify.toISOString(),
    leadMinutes: schedule.leadMinutes,
    href: `/videos/${ws.id}`,
    videoId: ws.id,
    done: false,
    createdAt: new Date().toISOString(),
  };

  saveReminders([rem, ...current]);
}

export function deleteVideoReminders(videoId: string): void {
  saveReminders(loadReminders().filter((r) => r.videoId !== videoId));
}

export function addCustomReminder(opts: {
  title: string;
  body?: string;
  date: string;
  time: string;
  leadMinutes?: LeadMinutes;
  href?: string;
}): VantaReminder | null {
  const target = combineDateTime(opts.date, opts.time);
  if (!target) return null;
  const lead = opts.leadMinutes ?? loadReminderSettings().defaultLeadMinutes;
  const notify = new Date(target.getTime() - lead * 60 * 1000);
  const rem: VantaReminder = {
    id: `rem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: opts.title.trim(),
    body: (opts.body || "").trim() || `ميعاد الخطة: ${formatRelativeReminderTime(target)}`,
    kind: "custom",
    targetAt: target.toISOString(),
    notifyAt: notify.toISOString(),
    leadMinutes: lead,
    href: opts.href || "/videos",
    done: false,
    createdAt: new Date().toISOString(),
  };
  saveReminders([rem, ...loadReminders()]);
  return rem;
}

export function markReminderDone(id: string): void {
  saveReminders(loadReminders().map((r) => (r.id === id ? { ...r, done: true } : r)));
}

export function snoozeReminder(id: string, minutes: number): void {
  const until = new Date(Date.now() + minutes * 60 * 1000).toISOString();
  clearReminderFired(id);
  saveReminders(
    loadReminders().map((r) =>
      r.id === id ? { ...r, snoozedUntil: until, notifyAt: until, done: false } : r
    )
  );
}

export function deleteReminder(id: string): void {
  clearReminderFired(id);
  saveReminders(loadReminders().filter((r) => r.id !== id));
}

/**
 * تنبيهات مراجعة ما بعد النشر التلقائية (24 س / 48 س / 7 أيام) لأي فيديو اتسجل تاريخ نشره
 */
export function getDuePostPublishCheckins(): VantaReminder[] {
  const settings = loadReminderSettings();
  if (!settings.postPublishAlerts) return [];
  const rooms = loadWorkspaces();
  const now = Date.now();
  const results: VantaReminder[] = [];

  for (const room of rooms) {
    const pub = room.postPublish?.publishedAt;
    if (!pub) continue;
    const pubMs = new Date(pub).getTime();
    if (!Number.isFinite(pubMs)) continue;

    const checks: { hours: number; label: string; filled: boolean }[] = [
      { hours: 24, label: "24 ساعة", filled: Boolean(room.postPublish.views24h) },
      { hours: 48, label: "48 ساعة", filled: Boolean(room.postPublish.views48h) },
      { hours: 168, label: "7 أيام", filled: Boolean(room.postPublish.views7d) },
    ];

    for (const c of checks) {
      if (c.filled) continue;
      const dueMs = pubMs + c.hours * 3600 * 1000;
      if (now >= dueMs) {
        results.push({
          id: `checkin_${room.id}_${c.hours}h`,
          title: `راجع أرقام الفيديو (${c.label})`,
          body: room.approvedTitle || room.name,
          kind: "post_checkin",
          targetAt: new Date(dueMs).toISOString(),
          notifyAt: new Date(dueMs).toISOString(),
          leadMinutes: 0,
          href: `/videos/${room.id}`,
          videoId: room.id,
          done: false,
          createdAt: pub,
        });
        break; // أهم متابعة واحدة لكل فيديو عشان منعملش زحمة
      }
    }
  }
  return results;
}

export function getActiveReminders(limit = 10): VantaReminder[] {
  const saved = loadReminders().filter((r) => !r.done);
  const combined = [...saved, ...getDuePostPublishCheckins()];
  return combined
    .sort((a, b) => new Date(a.targetAt).getTime() - new Date(b.targetAt).getTime())
    .slice(0, limit);
}

export function getDueRemindersNow(): VantaReminder[] {
  const now = Date.now();
  const candidates = getActiveReminders(30);
  return candidates.filter((r) => {
    const fireAt = new Date(r.snoozedUntil || r.notifyAt).getTime();
    if (now < fireAt) return false;
    // لا نطلق تنبيهاً قديماً مر عليه أكثر من 3 أيام بدون فتح التطبيق إلا كتنبيه داخل التطبيق
    const slot = r.snoozedUntil || r.notifyAt;
    return !wasReminderFired(r.id, slot);
  });
}

export function shouldFireDailyReminderNow(): boolean {
  if (typeof window === "undefined") return false;
  const settings = loadReminderSettings();
  if (!settings.dailyEnabled || !settings.dailyTime) return false;
  const now = new Date();
  const today = toLocalDateISO(now);
  if (window.localStorage.getItem(DAILY_FIRED_KEY) === today) return false;

  const [hh, mm] = settings.dailyTime.split(":").map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return false;
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
  const diff = now.getTime() - target.getTime();
  return diff >= 0 && diff <= 2 * 60 * 60 * 1000;
}

export function markDailyReminderFired(): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(DAILY_FIRED_KEY, toLocalDateISO());
  }
}

export async function dispatchBrowserNotification(opts: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) return false;
  if (Notification.permission !== "granted") return false;

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon: "/icons/vanta-192.png",
          badge: "/icons/vanta-192.png",
          dir: "rtl",
          lang: "ar",
          tag: opts.tag || "vanta-reminder",
          data: { url: opts.url || "/" },
        });
        return true;
      }
    }
    const notif = new Notification(opts.title, {
      body: opts.body,
      icon: "/icons/vanta-192.png",
      dir: "rtl",
      lang: "ar",
      tag: opts.tag || "vanta-reminder",
    });
    notif.onclick = () => {
      window.focus();
      if (opts.url) window.location.href = opts.url;
    };
    return true;
  } catch {
    return false;
  }
}

export function formatRelativeReminderTime(input: string | Date): string {
  const target = typeof input === "string" ? new Date(input) : input;
  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  const timeFormatted = target.toLocaleTimeString("ar-EG", {
    hour: "numeric",
    minute: "2-digit",
  });

  const isSameDay =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate();

  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  const isTomorrow =
    target.getFullYear() === tomorrow.getFullYear() &&
    target.getMonth() === tomorrow.getMonth() &&
    target.getDate() === tomorrow.getDate();

  if (diffMs < -60 * 60 * 1000) {
    return isSameDay ? `فات ميعاده (${timeFormatted})` : "فات ميعاده";
  }
  if (diffMs < 0) return `دلوقتي (${timeFormatted})`;
  if (diffMs < 60 * 60 * 1000) {
    const mins = Math.max(1, Math.round(diffMs / 60000));
    return `بعد ${mins} دقيقة`;
  }
  if (isSameDay) return `النهاردة ${timeFormatted}`;
  if (isTomorrow) return `بكرة ${timeFormatted}`;

  const dateFormatted = target.toLocaleDateString("ar-EG", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return `${dateFormatted} · ${timeFormatted}`;
}

/**
 * تصدير ميعاد الفيديو كملف تقويم (.ics) — يضمن منبّه أصلي على الموبايل حتى لو التطبيق مقفول تماماً
 */
export function downloadVideoCalendarIcs(ws: VideoWorkspace, schedule: VideoSchedule): boolean {
  const start = combineDateTime(schedule.date, schedule.time);
  if (!start) return false;
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");

  const kindLabel = SCHEDULE_KIND_LABELS[schedule.kind];
  const title = `VANTA: ${kindLabel} — ${ws.approvedTitle || ws.name}`;
  const desc = [
    ws.promise ? `الوعد: ${ws.promise}` : "",
    ws.hook ? `المقدمة: ${ws.hook}` : "",
    `رابط الغرفة: ${typeof window !== "undefined" ? window.location.origin : ""}/videos/${ws.id}`,
  ]
    .filter(Boolean)
    .join("\\n");

  const alarmMinutes = Math.max(0, schedule.leadMinutes || 15);
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VANTA//Creator Schedule//AR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:vanta-${ws.id}@remotelly.site`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${title.replace(/[\r\n]/g, " ")}`,
    `DESCRIPTION:${desc.replace(/[\r\n]/g, " ")}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${title.replace(/[\r\n]/g, " ")}`,
    `TRIGGER:-PT${alarmMinutes}M`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vanta-${schedule.kind}-${schedule.date}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
