"use client";

import { useState } from "react";
import {
  AppBar,
  Card,
  Chip,
  DateText,
  EmptyState,
  ErrorState,
  FormField,
  ListRow,
  MoneyText,
  PrimaryButton,
  ProgressBar,
  SecondaryButton,
  SegmentedControl,
  Sheet,
  Skeleton,
  StatusBadge,
  Toast,
} from "@/components/ui";
import { Coffee } from "lucide-react";

export default function DesignShowcasePage() {
  const [seg, setSeg] = useState<"expenses" | "installments">("expenses");
  const [chipSelected, setChipSelected] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar title="نظام التصميم" subtitle="المكونات الثمانية عشر وحالاتها" />
      <Toast message={toastMsg} />

      <div className="p-4 space-y-4">
        <Card className="space-y-3">
          <p className="text-[15px] font-bold">الأزرار والشارات</p>
          <PrimaryButton onClick={() => setToastMsg("تم الحفظ بنجاح")}>زر أساسي نشط</PrimaryButton>
          <PrimaryButton disabled>زر أساسي مقفول</PrimaryButton>
          <PrimaryButton loading>جاري</PrimaryButton>
          <SecondaryButton onClick={() => setSheetOpen(true)}>افتح الشيت</SecondaryButton>
          <div className="flex flex-wrap gap-2 pt-1">
            <Chip label="مختار" selected={chipSelected} onClick={() => setChipSelected(!chipSelected)} />
            <Chip label="غير مختار" selected={false} />
            <StatusBadge status="paid" />
            <StatusBadge status="overdue" />
            <StatusBadge status="upcoming" />
          </div>
        </Card>

        <Card className="space-y-3">
          <p className="text-[15px] font-bold">الأرقام والتواريخ والتقدم</p>
          <MoneyText amount={11800} decimals={0} className="text-[32px] font-bold text-[#FFFFFF]" />
          <div className="flex items-center gap-3">
            <DateText date={new Date()} mode="weekday" />
            <DateText date={new Date()} mode="relative" />
          </div>
          <ProgressBar percent={65} />
          <SegmentedControl
            value={seg}
            onChange={setSeg}
            options={[
              { value: "expenses", label: "مصروفات" },
              { value: "installments", label: "أقساط" },
            ]}
          />
          <ListRow
            icon={<Coffee className="w-4 h-4 stroke-[1.75]" />}
            title="كافيه بـ اسم طويل للتجربة يقطع بـ ellipsis"
            subtitle="أكل"
            end={<MoneyText amount={85} />}
          />
        </Card>

        <Card className="space-y-3">
          <p className="text-[15px] font-bold">الحقول</p>
          <FormField label="المبلغ" error="الحد الأقصى 99,999,999.99">
            <input
              type="text"
              defaultValue="100,000,000"
              className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
            />
          </FormField>
        </Card>

        <Card className="space-y-2">
          <p className="text-[15px] font-bold">التحميل</p>
          <Skeleton className="h-[56px] w-full" />
          <Skeleton className="h-[56px] w-full" />
        </Card>

        <EmptyState title="لسه مسجلتش حاجة" description="أضف أول مصروف عشان يظهر هنا" />
        <ErrorState onRetry={() => setToastMsg("جاري إعادة المحاولة")} />
      </div>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="نموذج الشيت">
        <p className="text-[14px] text-[#9A9A9A]">كل الإضافات والتعديلات بتفتح في شيت من تحت.</p>
        <PrimaryButton onClick={() => setSheetOpen(false)}>تمام</PrimaryButton>
      </Sheet>
    </div>
  );
}
