"use client";

import React, { useEffect, useState } from "react";
import { expenseApi } from "@/lib/api";
import { toLocalDateString } from "@/lib/vanta";
import { FormField, PrimaryButton, SegmentedControl, Sheet } from "@/components/ui";
import { Mic, MicOff } from "lucide-react";

export const EXPENSE_CATEGORIES = [
  { id: "food", label: "أكل" },
  { id: "transport", label: "مواصلات" },
  { id: "bills", label: "فواتير" },
  { id: "shopping", label: "تسوق" },
  { id: "housing", label: "سكن" },
  { id: "health", label: "صحة" },
  { id: "entertainment", label: "ترفيه" },
  { id: "other", label: "أخرى" },
];

export function ExpenseSheet({
  open,
  onClose,
  onSaved,
  initialExpense,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  initialExpense?: any | null;
}) {
  const [mode, setMode] = useState<"write" | "voice">("write");
  const [amount, setAmount] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("food");
  const [date, setDate] = useState(toLocalDateString());
  const [errors, setErrors] = useState<{ amount?: string; title?: string; date?: string }>({});
  const [saving, setSaving] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [voiceHint, setVoiceHint] = useState("");

  useEffect(() => {
    if (!open) return;
    setMode("write"); // دائماً يفتح على الكتابة أولاً
    setErrors({});
    setVoiceHint("");
    if (initialExpense) {
      setAmount(String(initialExpense.amount ?? ""));
      setTitle(initialExpense.title || "");
      setCategory(initialExpense.category || "food");
      setDate(initialExpense.date || toLocalDateString());
    } else {
      setAmount("");
      setTitle("");
      setCategory("food");
      setDate(toLocalDateString());
    }
  }, [open, initialExpense]);

  const handleAmountChange = (val: string) => {
    // السماح بالأرقام ونقطة عشرية واحدة وخانتين عشريتين فقط ومنع أي قيمة فوق 99,999,999.99
    if (val === "") {
      setAmount("");
      return;
    }
    if (!/^\d{0,8}(\.\d{0,2})?$/.test(val)) return;
    const num = Number(val);
    if (num > 99999999.99) {
      setErrors((prev) => ({ ...prev, amount: "الحد الأقصى للمبلغ 99,999,999.99 ج.م" }));
      return;
    }
    setErrors((prev) => ({ ...prev, amount: undefined }));
    setAmount(val);
  };

  const parseSpeech = (rawText: string) => {
    const normalized = rawText
      .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString())
      .toLowerCase();

    const matchNum = normalized.match(/\d+(\.\d{1,2})?/);
    if (matchNum && Number(matchNum[0]) <= 99999999.99) {
      setAmount(matchNum[0]);
    }
    if (/(اكل|أكل|مطعم|كافيه|قهوة|فطار|غدا|عشا)/.test(normalized)) setCategory("food");
    else if (/(اوبر|أوبر|تاكسي|بنزين|مواصلات|مترو)/.test(normalized)) setCategory("transport");
    else if (/(كهربا|غاز|نت|فاتورة|فواتير|شحن)/.test(normalized)) setCategory("bills");
    else if (/(دوا|صيدلية|دكتور|علاج)/.test(normalized)) setCategory("health");
    else if (/(ايجار|إيجار|سكن)/.test(normalized)) setCategory("housing");
    else if (/(سينما|خروجة|ترفيه)/.test(normalized)) setCategory("entertainment");
    else setCategory("shopping");

    setTitle(rawText.slice(0, 60));
    setMode("write");
    setVoiceHint("راجع المبلغ والاسم واضغط حفظ.");
  };

  const startVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceHint("المتصفح لا يدعم التسجيل الصوتي مباشرة.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "ar-EG";
    recognition.onstart = () => setIsRecording(true);
    recognition.onresult = (e: any) => {
      setIsRecording(false);
      parseSpeech(e.results[0][0].transcript);
    };
    recognition.onerror = () => {
      setIsRecording(false);
      setVoiceHint("تعذر التقاط الصوت، اكتب المصروف يدوياً.");
    };
    recognition.onend = () => setIsRecording(false);
    recognition.start();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { amount?: string; title?: string; date?: string } = {};
    const num = Number(amount);

    if (!amount || Number.isNaN(num) || num < 0.01) {
      nextErrors.amount = "اكتب مبلغ أكبر من صفر";
    } else if (num > 99999999.99) {
      nextErrors.amount = "الحد الأقصى للمبلغ 99,999,999.99 ج.م";
    }
    if (!title.trim()) {
      nextErrors.title = "اكتب اسم المصروف";
    }
    if (!date) {
      nextErrors.date = "اختر التاريخ";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      if (initialExpense?.id) {
        await expenseApi.update(initialExpense.id, {
          title: title.trim(),
          amount: num,
          category,
          date,
        });
        onSaved("تم تعديل المصروف");
      } else {
        await expenseApi.create({
          title: title.trim(),
          amount: num,
          category,
          date,
        });
        onSaved("تم تسجيل المصروف");
      }
      onClose();
    } catch (err: any) {
      setErrors({ amount: err?.message || "تعذر حفظ المصروف" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={initialExpense ? "تعديل المصروف" : "مصروف جديد"}>
      {!initialExpense && (
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: "write", label: "بالكتابة" },
            { value: "voice", label: "بالصوت" },
          ]}
        />
      )}

      {mode === "voice" ? (
        <div className="py-4 text-center space-y-3">
          <button
            type="button"
            onClick={startVoice}
            aria-label="تسجيل صوتي"
            className={`w-16 h-16 rounded-[999px] mx-auto flex items-center justify-center ${
              isRecording ? "bg-[#FF2357] text-[#FFFFFF]" : "bg-[#C4FF00] text-[#050505]"
            }`}
          >
            {isRecording ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
          </button>
          <p className="text-[13px] text-[#9A9A9A]">
            {isRecording ? "جاري الاستماع..." : "اضغط وقول مثلاً: صرفت 85 جنيه كافيه"}
          </p>
          {voiceHint && <p className="text-[12px] font-semibold text-[#C4FF00]">{voiceHint}</p>}
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {voiceHint && <p className="text-[12px] font-semibold text-[#C4FF00]">{voiceHint}</p>}

          <FormField label="المبلغ (ج.م)" error={errors.amount}>
            <input
              type="text"
              inputMode="decimal"
              value={amount}
              onChange={(e) => handleAmountChange(e.target.value)}
              placeholder="0.00"
              dir="ltr"
              className="w-full h-[48px] px-3 bg-transparent text-[16px] font-bold text-[#FFFFFF] text-right outline-none"
            />
          </FormField>

          <FormField label="الاسم" error={errors.title}>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setErrors((p) => ({ ...p, title: undefined }));
              }}
              placeholder="مثال: كافيه، تاكسي، سوبر ماركت"
              className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          <FormField label="التصنيف">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-[48px] px-3 bg-[#141414] text-[14px] text-[#FFFFFF] rounded-[8px] outline-none"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="التاريخ" error={errors.date}>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          <PrimaryButton type="submit" loading={saving}>
            حفظ
          </PrimaryButton>
        </form>
      )}
    </Sheet>
  );
}
