/**
 * Formatter موحد للأرقام المالية والتواريخ بالأرقام اللاتينية (0-9) داخل واجهة RTL
 */

export function formatMoney(value: number | string | null | undefined, decimals = 2): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  const abs = Math.abs(num);
  const effectiveDecimals = decimals === 0 && Number.isInteger(abs) ? 0 : decimals;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: effectiveDecimals,
    maximumFractionDigits: effectiveDecimals,
  }).format(abs);
}

export function formatNumber(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 0,
  }).format(num);
}

function parseSafeDate(input: string | Date): Date {
  if (input instanceof Date) return input;
  // إذا كان التاريخ YYYY-MM-DD نضيف منتصف اليوم لتجنب انحراف التوقيت
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split("-").map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  return new Date(input);
}

export function formatDateArabic(input: string | Date): string {
  const date = parseSafeDate(input);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();

  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

export function formatWeekdayDate(input: string | Date): string {
  const date = parseSafeDate(input);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();

  return new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(sameYear ? {} : { year: "numeric" }),
  }).format(date);
}

export function formatRelativeDays(input: string | Date): string {
  const target = parseSafeDate(input);
  if (Number.isNaN(target.getTime())) return "";

  const today = new Date();
  today.setHours(12, 0, 0, 0);
  target.setHours(12, 0, 0, 0);

  const diff = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff === 0) return "النهاردة";
  if (diff === 1) return "بكرة";
  if (diff === -1) return "أمس";
  if (diff > 1) return `بعد ${diff} أيام`;
  return `فات ${Math.abs(diff)} أيام`;
}
