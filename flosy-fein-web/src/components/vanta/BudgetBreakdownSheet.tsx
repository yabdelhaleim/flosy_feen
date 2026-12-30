"use client";

import { MoneyText, Sheet } from "@/components/ui";

export function BudgetBreakdownSheet({
  open,
  onClose,
  summary,
}: {
  open: boolean;
  onClose: () => void;
  summary: any;
}) {
  if (!summary) return null;

  const rows = [
    { label: "المرتب الشهري", amount: summary.salary?.amount ?? 0, sign: false },
    { label: "الأقساط المستحقة", amount: -(summary.installments?.due_total ?? 0), sign: true },
    { label: "محجوز للهدف", amount: -(summary.goal_reserve ?? 0), sign: true },
    { label: "مصروفات الشهر المالي", amount: -(summary.expenses?.fiscal_total ?? 0), sign: true },
  ];

  return (
    <Sheet open={open} onClose={onClose} title="الرقم ده جه منين">
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex items-center justify-between py-2 border-b border-[#2A2A2A] text-[14px]"
          >
            <span className="text-[#9A9A9A]">{r.label}</span>
            <MoneyText
              amount={r.amount}
              showSign={r.sign}
              className={
                r.amount < 0 ? "text-[14px] font-semibold text-[#FF2357]" : "text-[14px] font-semibold text-[#FFFFFF]"
              }
            />
          </div>
        ))}

        <div className="flex items-center justify-between py-2 border-b border-[#2A2A2A] text-[14px]">
          <span className="text-[#9A9A9A]">الأيام الباقية ليوم القبض</span>
          <bdi className="font-semibold text-[#FFFFFF] font-display tabular-nums">
            {summary.fiscal_period?.days_remaining ?? 1} أيام
          </bdi>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[15px] font-bold text-[#FFFFFF]">فاضل لك النهاردة</span>
          <MoneyText
            amount={summary.budget?.remaining_today ?? 0}
            decimals={0}
            className={`text-[20px] font-bold ${
              (summary.budget?.remaining_today ?? 0) < 0 ? "text-[#FF2357]" : "text-[#C4FF00]"
            }`}
            currencyClassName="text-[13px] font-semibold text-[#9A9A9A]"
          />
        </div>
      </div>
    </Sheet>
  );
}
