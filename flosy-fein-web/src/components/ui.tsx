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
    <header className="sticky top-0 z-30 bg-[#050505] border-b border-[#2A2A2A] px-4 min-h-[52px] py-2 flex items-center justify-between">
      <div>
        <h1 className="text-[20px] font-bold leading-[1.3] text-[#FFFFFF]">{title}</h1>
        {subtitle && <p className="text-[11px] font-semibold text-[#9A9A9A] mt-0.5">{subtitle}</p>}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
  );
}

// 2. Card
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
      className={`bg-[#141414] border border-[#2A2A2A] rounded-[12px] p-4 transition-colors duration-150 ease-out ${
        onClick ? "cursor-pointer hover:border-[#3A3A3A]" : ""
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
  className = "text-[14px] font-semibold text-[#FFFFFF]",
  currencyClassName = "text-[11px] font-semibold text-[#9A9A9A]",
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
          <div className="w-8 h-8 rounded-[999px] bg-[#1D1D1D] border border-[#2A2A2A] flex items-center justify-center shrink-0 text-[#9A9A9A]">
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[#FFFFFF] truncate">{title}</p>
          {subtitle && <p className="text-[11px] font-semibold text-[#9A9A9A] truncate">{subtitle}</p>}
        </div>
      </div>
      {end && <div className="w-[96px] shrink-0 text-left flex justify-end">{end}</div>}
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
      className={`w-full h-[48px] px-4 rounded-[12px] font-bold text-[14px] flex items-center justify-center gap-2 transition-colors duration-150 ease-out ${
        isDisabled
          ? "bg-[#2A2A2A] text-[#666666] cursor-not-allowed"
          : "bg-[#C4FF00] text-[#050505] hover:bg-[#D4FF33]"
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
      className={`w-full h-[48px] px-4 rounded-[12px] font-bold text-[14px] border border-[#3A3A3A] text-[#FFFFFF] bg-transparent hover:bg-[#1D1D1D] flex items-center justify-center gap-2 transition-colors duration-150 ease-out disabled:opacity-40 ${className}`}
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
      className={`h-[32px] px-3 rounded-[999px] text-[12px] font-semibold border shrink-0 transition-colors duration-150 ease-out ${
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
            className={`min-h-[40px] px-2 rounded-[8px] text-[13px] font-bold transition-colors duration-150 ease-out ${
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
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#1D1D1D] border-t sm:border border-[#2A2A2A] rounded-t-[16px] sm:rounded-[16px] p-4 pb-6 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        <div className="w-10 h-1 bg-[#3A3A3A] rounded-[999px] mx-auto" />
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-[44px] h-[44px] flex items-center justify-center text-[#9A9A9A] hover:text-[#FFFFFF]"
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
    <Card className="text-center py-6 space-y-2">
      <div className="flex justify-center text-[#9A9A9A]">
        {icon || <Inbox className="w-8 h-8 stroke-[1.75]" />}
      </div>
      <h3 className="text-[15px] font-bold text-[#FFFFFF]">{title}</h3>
      <p className="text-[13px] text-[#9A9A9A]">{description}</p>
      {actionLabel && onAction && (
        <div className="pt-2 max-w-[220px] mx-auto">
          <PrimaryButton onClick={onAction}>{actionLabel}</PrimaryButton>
        </div>
      )}
    </Card>
  );
}

// 11. ErrorState
export function ErrorState({
  message = "مش قادر أجيب بياناتك",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="text-center py-6 space-y-2 border-[#FF2357]/40">
      <div className="flex justify-center text-[#FF2357]">
        <AlertCircle className="w-8 h-8 stroke-[1.75]" />
      </div>
      <p className="text-[14px] font-semibold text-[#FFFFFF]">{message}</p>
      {onRetry && (
        <div className="pt-2 max-w-[180px] mx-auto">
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
    <div className="w-full h-[6px] bg-[#2A2A2A] rounded-[999px] overflow-hidden">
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
    paid: { text: label || "تم الدفع", cls: "text-[#00BB7F] bg-[#00BB7F]/12" },
    overdue: { text: label || "متأخر", cls: "text-[#FF2357] bg-[#FF2357]/12" },
    upcoming: { text: label || "جاي", cls: "text-[#9A9A9A] bg-[#9A9A9A]/12" },
  }[status];

  return (
    <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-[999px] ${config.cls}`}>
      {config.text}
    </span>
  );
}

// 15. DateText
export function DateText({
  date,
  mode = "date",
  className = "text-[11px] font-semibold text-[#9A9A9A]",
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
      <label className="block text-[11px] font-semibold text-[#9A9A9A]">{label}</label>
      <div
        className={`rounded-[8px] border transition-colors duration-150 ${
          error
            ? "border-[#FF2357]"
            : "border-[#2A2A2A] focus-within:border-[#C4FF00]"
        } bg-[#141414]`}
      >
        {children}
      </div>
      {error && <p className="text-[11px] font-semibold text-[#FF2357]">{error}</p>}
    </div>
  );
}

// 17. Toast
export function Toast({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="fixed bottom-[136px] left-1/2 -translate-x-1/2 z-50 max-w-[90%] bg-[#1D1D1D] border border-[#C4FF00] text-[#FFFFFF] px-4 py-2 rounded-[999px] text-[12px] font-semibold whitespace-nowrap">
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
    <div className="relative w-full h-[48px] flex items-center justify-between px-3">
      <button
        type="button"
        onClick={openPicker}
        aria-label={ariaLabel}
        className="w-full h-full flex items-center justify-between text-[14px] font-semibold text-[#FFFFFF]"
      >
        <bdi className="font-display tabular-nums" dir="ltr">
          {formatDMY(value)}
        </bdi>
        <Calendar className="w-4 h-4 text-[#9A9A9A] shrink-0" />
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
