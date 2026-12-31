"use client";

import React, { useEffect, useState } from "react";
import { expenseApi } from "@/lib/api";
import { toLocalDateString } from "@/lib/vanta";
import { DateInput, FormField, PrimaryButton, SegmentedControl, Sheet } from "@/components/ui";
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
  initialMode = "write",
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  initialExpense?: any | null;
  initialMode?: "write" | "voice";
}) {
  const [mode, setMode] = useState<"write" | "voice">(initialMode);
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
    setMode(initialExpense ? "write" : initialMode);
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
  }, [open, initialExpense, initialMode]);

  const handleAmountChange = (val: string) => {
    if (val === "") {
      setAmount("");
      setErrors((prev) => ({ ...prev, amount: undefined }));
      return;
    }
    if (!/^\d*(\.\d{0,2})?$/.test(val)) return;
    setAmount(val);
    const num = Number(val);
    if (num > 999999999.99) {
      setErrors((prev) => ({ ...prev, amount: "الحد الأقصى للمبلغ 999,999,999.99 ج.م" }));
    } else {
      setErrors((prev) => ({ ...prev, amount: undefined }));
    }
  };

  const parseSpeech = (rawText: string) => {
    const normalized = rawText
      .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString())
      .toLowerCase();

    const matchNum = normalized.match(/\d+(\.\d{1,2})?/);
    if (matchNum && Number(matchNum[0]) <= 999999999.99) {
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
      setVoiceHint("المتصفح مش بيدعم التسجيل الصوتي — اكتب المصروف يدوياً.");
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
      setVoiceHint("ما سمعتش الصوت كويس — جرّب تاني أو اكتب المصروف.");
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
    } else if (num > 999999999.99) {
      nextErrors.amount = "الحد الأقصى للمبلغ 999,999,999.99 ج.م";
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
      setErrors({ amount: err?.message || "تعذر حفظ المصروف — جرّب تاني" });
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
        <div className="py-5 text-center space-y-4">
          <button
            type="button"
            onClick={startVoice}
            aria-label={isRecording ? "إيقاف التسجيل" : "ابدأ التسجيل الصوتي"}
            className={`w-[72px] h-[72px] rounded-[999px] mx-auto flex items-center justify-center transition-colors ${
              isRecording ? "bg-[#FF2357] text-[#FFFFFF]" : "bg-[#C4FF00] text-[#050505]"
            }`}
          >
            {isRecording ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
          </button>
          <p className="text-[16px] text-[#9A9A9A] leading-relaxed">
            {isRecording ? "جاري الاستماع..." : "اضغط وقول مثلاً: صرفت 85 جنيه كافيه"}
          </p>
          {voiceHint && <p className="text-[13px] font-semibold text-[#C4FF00]">{voiceHint}</p>}
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-3">
          {voiceHint && <p className="text-[13px] font-semibold text-[#C4FF00]">{voiceHint}</p>}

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
              className="w-full h-[48px] px-3 bg-transparent text-[16px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          <FormField label="التصنيف">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-[48px] px-3 bg-[#141414] text-[16px] text-[#FFFFFF] rounded-[8px] outline-none"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="التاريخ" error={errors.date}>
            <DateInput value={date} onChange={setDate} ariaLabel="تاريخ المصروف" />
          </FormField>

          <PrimaryButton type="submit" loading={saving}>
            حفظ
          </PrimaryButton>
        </form>
      )}
    </Sheet>
  );
}
