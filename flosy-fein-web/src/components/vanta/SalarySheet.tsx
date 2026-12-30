"use client";

import React, { useEffect, useState } from "react";
import { profileApi } from "@/lib/api";
import { FormField, PrimaryButton, Sheet } from "@/components/ui";

export function SalarySheet({
  open,
  onClose,
  initialSalary,
  initialDay,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  initialSalary?: number;
  initialDay?: number;
  onSaved: () => void;
}) {
  const [salary, setSalary] = useState("");
  const [day, setDay] = useState("25");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSalary(initialSalary && initialSalary > 0 ? String(initialSalary) : "");
    setDay(String(initialDay || 25));
    setError("");
  }, [open, initialSalary, initialDay]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sNum = Number(salary);
    const dNum = parseInt(day, 10);
    if (!salary || Number.isNaN(sNum) || sNum <= 0 || sNum > 999999999.99) {
      setError("اكتب قيمة مرتب صحيحة من 1 إلى 999,999,999.99");
      return;
    }
    if (Number.isNaN(dNum) || dNum < 1 || dNum > 31) {
      setError("يوم القبض لازم يكون من 1 لـ 31");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await profileApi.update({ salary_amount: sNum, salary_day: dNum });
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || "تعذر تحديث المرتب");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="تعديل المرتب ويوم القبض">
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <FormField label="المرتب الشهري (ج.م)" error={error}>
          <input
            type="text"
            inputMode="decimal"
            value={salary}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "" || /^\d*(\.\d{0,2})?$/.test(v)) {
                setSalary(v);
                if (Number(v) > 999999999.99) {
                  setError("الحد الأقصى للمرتب 999,999,999.99 ج.م");
                } else {
                  setError("");
                }
              }
            }}
            placeholder="15000"
            dir="ltr"
            className="w-full h-[48px] px-3 bg-transparent text-[16px] font-bold text-[#FFFFFF] text-right outline-none"
          />
        </FormField>

        <FormField label="يوم القبض في الشهر (1 - 31)">
          <input
            type="number"
            min={1}
            max={31}
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="w-full h-[48px] px-3 bg-transparent text-[14px] font-bold text-[#FFFFFF] outline-none"
          />
        </FormField>

        <PrimaryButton type="submit" loading={saving}>
          حفظ
        </PrimaryButton>
      </form>
    </Sheet>
  );
}
