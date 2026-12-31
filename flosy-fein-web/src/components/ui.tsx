"use client";

import React, { useRef } from "react";
import { AlertCircle, Calendar, Inbox, X } from "lucide-react";
import { formatDateArabic, formatMoney, formatRelativeDays, formatWeekdayDate } from "@/lib/formatters";

// 1. AppBar
export function AppBar({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 vanta-nav-glass px-5 min-h-[60px] py-3 flex items-center justify-between gap-3">
      <div className="min-w-0">
        {subtitle && (
          <p className="text-[12px] font-medium text-[#9A9A9A] mb-0.5 truncate">{subtitle}</p>
        )}
        <h1 className="text-[24px] font-bold leading-[1.2] tracking-[-0.01em] text-[#FFFFFF] truncate">
          {title}
        </h1>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

// 2. Card (سطح لوني ناعم بدون حدود قاسية)
export function Card({
  children,
  className = "",
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === "Enter" || e.key === " ") && onClick() : undefined}
      className={`vanta-tonal-card p-5 transition-colors duration-150 ease-out ${
        onClick ? "cursor-pointer hover:bg-[#1D1D1D] active:scale-[0.99]" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

// 3. MoneyText
export function MoneyText({
  amount,
  decimals = 2,
  className = "text-[16px] font-semibold text-[#FFFFFF]",
  currencyClassName = "text-[12px] font-semibold text-[#9A9A9A]",
  showSign = false,
}: {
  amount: number | string | null | undefined;
  decimals?: number;
  className?: string;
  currencyClassName?: string;
  showSign?: boolean;
}) {
  const num = Number(amount ?? 0);
  const sign = showSign && num > 0 ? "+" : num < 0 ? "-" : "";
  return (
    <span className="inline-flex items-baseline gap-1 font-display tabular-nums">
      <bdi className={className}>
        {sign}
        {formatMoney(num, decimals)}
      </bdi>
      <span className={currencyClassName}>ج.م</span>
    </span>
  );
}

// 4. ListRow
export function ListRow({
  icon,
  title,
  subtitle,
  end,
  onClick,
  ariaLabel,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  end?: React.ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel || title}
      onClick={onClick}
      onKeyDown={onClick ? (e) => e.key === "Enter" && onClick() : undefined}
      className={`min-h-[56px] py-2 flex items-center justify-between gap-3 ${
        onClick ? "cursor-pointer" : ""
      }`}
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {icon && (
          <div className="w-10 h-10 rounded-[999px] bg-[#1D1D1D] border border-[#2A2A2A] flex items-center justify-center shrink-0 text-[#9A9A9A]">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold text-[#FFFFFF] truncate">{title}</p>
          {subtitle && (
            <p className="text-[12px] font-semibold text-[#9A9A9A] truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {end && <div className="shrink-0 text-left flex justify-end">{end}</div>}
    </div>
  );
}

// 5. PrimaryButton
export function PrimaryButton({
  children,
  onClick,
  type = "button",
  disabled = false,
  loading = false,
  ariaLabel,
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  loading?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const isDisabled = disabled || loading;
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      aria-label={ariaLabel}
      className={`w-full min-h-[48px] px-4 rounded-[12px] font-bold text-[15px] flex items-center justify-center gap-2 transition-colors duration-150 ease-out ${
        isDisabled
          ? "bg-[#2A2A2A] text-[#666666] cursor-not-allowed"
          : "bg-[#C4FF00] text-[#050505] hover:opacity-90 active:opacity-80"
      } ${className}`}
    >
      {loading ? "جاري التنفيذ..." : children}
    </button>
  );
}

// 6. SecondaryButton
export function SecondaryButton({
  children,
  onClick,
  type = "button",
  disabled = false,
  ariaLabel,
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      className={`w-full min-h-[48px] px-4 rounded-[12px] font-bold text-[15px] border border-[#3A3A3A] text-[#FFFFFF] bg-[#141414] hover:bg-[#1D1D1D] flex items-center justify-center gap-2 transition-colors duration-150 ease-out disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

// 7. Chip
export function Chip({
  label,
  selected = false,
  onClick,
}: {
  label: string;
  selected?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`min-h-[44px] px-4 rounded-[999px] text-[13px] font-semibold border shrink-0 transition-colors duration-150 ease-out ${
        selected
          ? "bg-[#1D1D1D] border-[#C4FF00] text-[#C4FF00]"
          : "bg-transparent border-[#2A2A2A] text-[#9A9A9A] hover:text-[#FFFFFF]"
      }`}
    >
      {label}
    </button>
  );
}

// 8. SegmentedControl
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (val: T) => void;
}) {
  return (
    <div
      className="grid gap-1 bg-[#1D1D1D] p-1 rounded-[12px] border border-[#2A2A2A]"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`min-h-[44px] px-2 rounded-[8px] text-[13px] font-bold transition-colors duration-150 ease-out ${
              active ? "bg-[#2A2A2A] text-[#FFFFFF]" : "text-[#9A9A9A] hover:text-[#FFFFFF]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// 9. Sheet (Bottom Sheet)
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#050505]/80 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#1D1D1D] border-t sm:border border-[#2A2A2A] rounded-t-[16px] sm:rounded-[16px] p-4 pb-6 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        <div className="w-10 h-1 bg-[#3A3A3A] rounded-[999px] mx-auto" />
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-bold text-[#FFFFFF]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-[44px] h-[44px] flex items-center justify-center rounded-[10px] text-[#9A9A9A] hover:text-[#FFFFFF]"
          >
            <X className="w-5 h-5 stroke-[1.75]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// 10. EmptyState
export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card className="text-center py-6 space-y-2.5">
      <div className="flex justify-center text-[#9A9A9A]">
        {icon || <Inbox className="w-8 h-8 stroke-[1.75]" />}
      </div>
      <h3 className="text-[16px] font-bold text-[#FFFFFF]">{title}</h3>
      <p className="text-[14px] text-[#9A9A9A] leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-2 max-w-[240px] mx-auto">
          <PrimaryButton onClick={onAction}>{actionLabel}</PrimaryButton>
        </div>
      )}
    </Card>
  );
}

// 11. ErrorState
export function ErrorState({
  message = "حصلت مشكلة في تحميل البيانات — تأكد من النت وجرّب تاني",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="text-center py-6 space-y-3 border-[#FF2357]/40">
      <div className="flex justify-center text-[#FF2357]">
        <AlertCircle className="w-8 h-8 stroke-[1.75]" />
      </div>
      <p className="text-[15px] font-semibold text-[#FFFFFF] leading-relaxed">{message}</p>
      {onRetry && (
        <div className="pt-1 max-w-[200px] mx-auto">
          <SecondaryButton onClick={onRetry}>حاول تاني</SecondaryButton>
        </div>
      )}
    </Card>
  );
}

// 12. Skeleton
export function Skeleton({ className = "h-12 w-full" }: { className?: string }) {
  return <div className={`bg-[#1D1D1D] rounded-[12px] animate-pulse ${className}`} />;
}

// 13. ProgressBar
export function ProgressBar({
  percent,
  color = "#C4FF00",
}: {
  percent: number;
  color?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="w-full h-[8px] bg-[#2A2A2A] rounded-[999px] overflow-hidden">
      <div
        className="h-full rounded-[999px] transition-all duration-150 ease-out"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
}

// 14. StatusBadge
export function StatusBadge({
  status,
  label,
}: {
  status: "paid" | "overdue" | "upcoming";
  label?: string;
}) {
  const config = {
    paid: { text: label || "تم الدفع", cls: "text-[#00BB7F] bg-[#00BB7F]/15" },
    overdue: { text: label || "متأخر", cls: "text-[#FF2357] bg-[#FF2357]/15" },
    upcoming: { text: label || "جاي", cls: "text-[#9A9A9A] bg-[#9A9A9A]/15" },
  }[status];

  return (
    <span className={`text-[12px] font-semibold px-2.5 py-1 rounded-[999px] ${config.cls}`}>
      {config.text}
    </span>
  );
}

// 15. DateText
export function DateText({
  date,
  mode = "date",
  className = "text-[12px] font-semibold text-[#9A9A9A]",
}: {
  date: string | Date;
  mode?: "date" | "weekday" | "relative";
  className?: string;
}) {
  const formatted =
    mode === "weekday"
      ? formatWeekdayDate(date)
      : mode === "relative"
        ? formatRelativeDays(date)
        : formatDateArabic(date);

  return <span className={className}>{formatted}</span>;
}

// 16. FormField
export function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-[12px] font-semibold text-[#9A9A9A]">{label}</label>
      <div
        className={`rounded-[8px] border transition-colors duration-150 ${
          error ? "border-[#FF2357]" : "border-[#2A2A2A] focus-within:border-[#C4FF00]"
        } bg-[#141414]`}
      >
        {children}
      </div>
      {error && <p className="text-[12px] font-semibold text-[#FF2357]">{error}</p>}
    </div>
  );
}

// 17. Toast
export function Toast({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed bottom-[152px] left-1/2 -translate-x-1/2 z-50 max-w-[92%] bg-[#1D1D1D] border border-[#C4FF00] text-[#FFFFFF] px-4 py-2.5 rounded-[999px] text-[13px] font-semibold text-center"
    >
      {message}
    </div>
  );
}

// 18. DateInput (يعرض دائماً يوم/شهر/سنة DD/MM/YYYY بغض النظر عن لغة المتصفح)
export function DateInput({
  value,
  onChange,
  min,
  ariaLabel = "اختر التاريخ",
}: {
  value: string;
  onChange: (isoDate: string) => void;
  min?: string;
  ariaLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const formatDMY = (iso: string) => {
    const parts = iso.split("-");
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  const openPicker = () => {
    const el = inputRef.current as any;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
        return;
      } catch {
        // fallback to focus/click
      }
    }
    el.focus();
    el.click();
  };

  return (
    <div className="relative w-full min-h-[48px] flex items-center justify-between px-3">
      <button
        type="button"
        onClick={openPicker}
        aria-label={ariaLabel}
        className="w-full min-h-[48px] flex items-center justify-between text-[15px] font-semibold text-[#FFFFFF]"
      >
        <bdi className="font-display tabular-nums" dir="ltr">
          {formatDMY(value)}
        </bdi>
        <Calendar className="w-5 h-5 text-[#9A9A9A] shrink-0" />
      </button>
      <input
        ref={inputRef}
        type="date"
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only"
        tabIndex={-1}
      />
    </div>
  );
}

// 19. Badge (تلتزم حصراً بألوان tokens.ts)
export type BadgeTone = "volt" | "emerald" | "amber" | "sky" | "rose" | "neutral";

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  const tones: Record<BadgeTone, string> = {
    volt: "bg-[#C4FF00]/15 text-[#C4FF00] border-[#C4FF00]/35",
    emerald: "bg-[#00BB7F]/15 text-[#00BB7F] border-[#00BB7F]/35",
    amber: "bg-[#F99C00]/15 text-[#F99C00] border-[#F99C00]/35",
    sky: "bg-[#1D1D1D] text-[#FFFFFF] border-[#3A3A3A]",
    rose: "bg-[#FF2357]/15 text-[#FF2357] border-[#FF2357]/35",
    neutral: "bg-[#1D1D1D] text-[#9A9A9A] border-[#2A2A2A]",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[999px] border text-[12px] font-bold leading-tight whitespace-nowrap ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

// 20. SectionHeader
export function SectionHeader({
  icon,
  title,
  subtitle,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <div className="w-9 h-9 rounded-[10px] bg-[#1D1D1D] border border-[#2A2A2A] text-[#C4FF00] flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h3 className="text-[16px] font-bold text-[#FFFFFF] leading-snug">{title}</h3>
          {subtitle && (
            <p className="text-[12px] font-semibold text-[#9A9A9A] mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

// 21. MetricTile
export function MetricTile({
  label,
  value,
  sublabel,
  accent = false,
  className = "",
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[12px] bg-[#050505] border border-[#2A2A2A] px-3 py-2.5 flex flex-col justify-between gap-1 ${className}`}
    >
      <span className="text-[12px] font-semibold text-[#9A9A9A] leading-tight">{label}</span>
      <bdi
        dir="ltr"
        className={`text-[18px] font-black font-display tabular-nums leading-tight ${
          accent ? "text-[#C4FF00]" : "text-[#FFFFFF]"
        }`}
      >
        {value}
      </bdi>
      {sublabel && (
        <span className="text-[12px] font-semibold text-[#9A9A9A] leading-tight">{sublabel}</span>
      )}
    </div>
  );
}

// 22. RingGauge (مؤشر دائري SVG للدرجات والنسب)
export function RingGauge({
  value,
  max = 100,
  size = 68,
  strokeWidth = 6,
  color = "#C4FF00",
  label,
  sublabel,
}: {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label?: string;
  sublabel?: string;
}) {
  const safeVal = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
  const pct = max > 0 ? safeVal / max : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#2A2A2A"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 0.5s cubic-bezier(0.16, 1, 0.3, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <bdi className="text-[15px] font-black font-display tabular-nums text-[#FFFFFF]">
          {label ?? Math.round(safeVal)}
        </bdi>
        {sublabel && (
          <span className="text-[12px] font-semibold text-[#9A9A9A] mt-0.5">{sublabel}</span>
        )}
      </div>
    </div>
  );
}

// 23. BarRow
export function BarRow({
  label,
  value,
  max = 100,
  displayValue,
  hint,
  color = "#C4FF00",
}: {
  label: string;
  value: number;
  max?: number;
  displayValue?: string;
  hint?: string;
  color?: string;
}) {
  const safeVal = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
  const pct = max > 0 ? Math.round((safeVal / max) * 100) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[13px]">
        <span className="font-semibold text-[#FFFFFF] truncate">{label}</span>
        <bdi className="font-bold font-display tabular-nums text-[#C4FF00] shrink-0">
          {displayValue ?? `${pct}%`}
        </bdi>
      </div>
      <div className="w-full h-[8px] bg-[#2A2A2A] rounded-[999px] overflow-hidden">
        <div
          className="h-full rounded-[999px] transition-all duration-300 ease-out"
          style={{ width: `${Math.max(2, pct)}%`, backgroundColor: color }}
        />
      </div>
      {hint && <p className="text-[12px] font-semibold text-[#9A9A9A] leading-snug">{hint}</p>}
    </div>
  );
}
