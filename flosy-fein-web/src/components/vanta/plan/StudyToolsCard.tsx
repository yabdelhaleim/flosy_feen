"use client";

import { useState } from "react";
import { copilotApi } from "@/lib/api";
import { PrimaryButton } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { BookOpen, CalendarClock, CheckCircle2 } from "lucide-react";

/**
 * أدوات المذاكرة والمراجعة المتباعدة — تظهر داخل "أهدافي" فقط لصاحب هدف المذاكرة
 */
export function StudyToolsCard({ onToast }: { onToast: (msg: string) => void }) {
  const [videoUrl, setVideoUrl] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoUrl.trim() && !rawNotes.trim()) {
      onToast("حط رابط فيديو أو اكتب ملاحظاتك الأول");
      return;
    }
    setSummarizing(true);
    setResult(null);
    try {
      const res = await copilotApi.summarizeStudy({
        video_url: videoUrl.trim() || undefined,
        notes: rawNotes.trim() || undefined,
      });
      setResult(res);
    } catch (err: any) {
      onToast(err?.message || "تعذر التلخيص دلوقتي");
    } finally {
      setSummarizing(false);
    }
  };

  const handleScheduleReview = async () => {
    if (!result?.title) return;
    try {
      const res = await copilotApi.scheduleSpacedRepetition(result.title);
      onToast(res.message || "اتجدولت مراجعة الدرس (3 و7 و21 يوم)");
    } catch (err: any) {
      onToast(err?.message || "تعذر الجدولة");
    }
  };

  return (
    <section id="study" className="vanta-bento-tile bg-[#141414] animate-rise">
      <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5 flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-[12px] bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5 stroke-[2.2]" />
        </span>
        <div>
          <h3 className="text-[15px] font-bold text-[#FFFFFF]">أدوات المذاكرة</h3>
          <p className="text-[12px] text-[#9A9A9A]">لخّص درسك وجدول المراجعة تلقائياً</p>
        </div>
      </div>

      <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />

      <div className="p-4 pt-1 space-y-3">
        <form onSubmit={handleSummarize} className="space-y-2.5">
          <input
            type="text"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="رابط فيديو الكورس على يوتيوب..."
            dir="ltr"
            className="clean-input w-full min-h-[46px] px-3.5 text-[14px]"
          />
          <textarea
            rows={3}
            value={rawNotes}
            onChange={(e) => setRawNotes(e.target.value)}
            placeholder="أو الصق ملاحظات الدرس هنا..."
            className="clean-input w-full p-3 text-[14px]"
          />
          <PrimaryButton type="submit" loading={summarizing} className="rounded-full">
            لخّص الدرس
          </PrimaryButton>
        </form>

        {result && (
          <div className="rounded-[16px] bg-[#050505] p-3.5 space-y-3 animate-fadeIn">
            <h4 className="text-[15px] font-bold text-[#FFFFFF]">{result.title}</h4>
            {result.key_points?.length > 0 && (
              <ul className="space-y-1.5">
                {result.key_points.map((pt: string, idx: number) => (
                  <li key={idx} className="flex items-start gap-2 text-[14px] text-[#FFFFFF]">
                    <CheckCircle2 className="w-4 h-4 text-[#C4FF00] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            )}
            <PrimaryButton onClick={handleScheduleReview} className="rounded-full">
              <CalendarClock className="w-4 h-4" />
              <span>جدول مراجعة (3 / 7 / 21 يوم)</span>
            </PrimaryButton>
          </div>
        )}
      </div>
    </section>
  );
}
