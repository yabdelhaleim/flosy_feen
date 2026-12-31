"use client";

import Link from "next/link";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { Check, ChevronLeft } from "lucide-react";

/**
 * قائمة بداية حية من 3 خطوات تعلّم المستخدم الجديد بالعمل الفعلي وتختفي لما تخلص
 */
export function CreatorChecklist({
  connectedDone,
  ideaDone,
  titleCheckedDone,
}: {
  connectedDone: boolean;
  ideaDone: boolean;
  titleCheckedDone: boolean;
}) {
  const steps = [
    {
      id: "connect",
      done: connectedDone,
      title: "اربط قناتك",
      hint: "عشان نشوف أرقامك الحقيقية",
      href: "/account#connect",
    },
    {
      id: "idea",
      done: ideaDone,
      title: "اختار أول فكرة فيديو",
      hint: "من بحث الأفكار الجاهزة",
      href: "/channel?tab=ideas",
    },
    {
      id: "title",
      done: titleCheckedDone,
      title: "اختبر عنوان الفيديو",
      hint: "اتأكد إنه يجذب المشاهد قبل التصوير",
      href: "/channel?tab=checker",
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  return (
    <section className="vanta-bento-tile bg-[#141414] animate-rise stagger-2">
      <div className="bg-[#1D1D1D] px-4 pt-3 pb-2 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">ابدأ في 3 خطوات</h2>
          <p className="text-[12px] text-[#9A9A9A]">كل خطوة بتتعلّم صح تلقائياً</p>
        </div>
        <span className="text-[12px] font-bold font-display text-[#C4FF00]">
          {doneCount} / {steps.length}
        </span>
      </div>
      <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={12} />
      <div className="p-3 pt-1 divide-y divide-[#2A2A2A]/60">
        {steps.map((s, idx) => (
          <Link
            key={s.id}
            href={s.href}
            className={`min-h-[50px] py-2 px-1 flex items-center justify-between gap-3 transition-opacity ${
              s.done ? "opacity-50" : "hover:bg-[#1D1D1D]/40 rounded-[12px]"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0 ${
                  s.done
                    ? "bg-[#C4FF00] text-[#050505]"
                    : "bg-[#1D1D1D] text-[#C4FF00] border border-[#C4FF00]/40"
                }`}
              >
                {s.done ? <Check className="w-3.5 h-3.5 stroke-[2.75]" /> : idx + 1}
              </span>
              <div className="min-w-0">
                <p
                  className={`text-[14px] font-bold truncate ${
                    s.done ? "line-through text-[#9A9A9A]" : "text-[#FFFFFF]"
                  }`}
                >
                  {s.title}
                </p>
                <p className="text-[12px] text-[#9A9A9A] truncate">{s.hint}</p>
              </div>
            </div>
            {!s.done && <ChevronLeft className="w-4 h-4 text-[#C4FF00] shrink-0" />}
          </Link>
        ))}
      </div>
    </section>
  );
}
