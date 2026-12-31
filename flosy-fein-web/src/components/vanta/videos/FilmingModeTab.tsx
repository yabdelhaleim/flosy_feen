"use client";

import { useEffect, useRef, useState } from "react";
import {
  buildVideoBriefMarkdown,
  formatDurationArabic,
  type ReadinessResult,
  type VideoWorkspace,
} from "@/lib/videoWorkspace";
import { Badge } from "@/components/ui";
import {
  CheckCircle2,
  Copy,
  FlipHorizontal2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
} from "lucide-react";

/**
 * وضع التصوير (Teleprompter) — يجمعلك المقدمة + السكريبت + اللقطات بخط كبير
 * مع تمرير تلقائي، تحكم في السرعة وحجم الخط، ونسخ ملف الفيديو كامل
 */
export function FilmingModeTab({
  ws,
  readiness,
  onChange,
  onToast,
}: {
  ws: VideoWorkspace;
  readiness: ReadinessResult;
  onChange: (next: VideoWorkspace) => void;
  onToast: (msg: string) => void;
}) {
  const [fontSize, setFontSize] = useState(24);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2); // 1 - 5
  const [mirror, setMirror] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const el = scrollRef.current;
      if (!el) return;
      el.scrollTop += speed * 0.7;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
        setPlaying(false);
      }
    }, 30);
    return () => window.clearInterval(id);
  }, [playing, speed]);

  const handleCopyAll = async () => {
    try {
      await navigator.clipboard.writeText(buildVideoBriefMarkdown(ws));
      onToast("اتنسخ ملف الفيديو كامل!");
    } catch {
      onToast("تعذر النسخ — جرّب تاني");
    }
  };

  const hasContent = Boolean(ws.hook.trim()) || ws.scriptBlocks.length > 0;
  const filmedCount = ws.scriptBlocks.filter((b) => b.filmed).length;

  return (
    <div className="space-y-3 pb-10">
      {/* شريط التحكم في وضع التصوير */}
      <section className="vanta-tonal-card p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              disabled={!hasContent}
              className="min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center gap-1.5 disabled:opacity-40"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{playing ? "إيقاف" : "تمرير تلقائي"}</span>
            </button>
            <button
              type="button"
              aria-label="رجوع للبداية"
              onClick={() => {
                setPlaying(false);
                if (scrollRef.current) scrollRef.current.scrollTop = 0;
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#050505] text-[#FFFFFF] flex items-center justify-center"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="تصغير الخط"
              onClick={() => setFontSize((s) => Math.max(18, s - 2))}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#050505] text-[#FFFFFF] flex items-center justify-center"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="تكبير الخط"
              onClick={() => setFontSize((s) => Math.min(38, s + 2))}
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#050505] text-[#FFFFFF] flex items-center justify-center"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="عكس الشاشة لمرآة التصوير"
              onClick={() => setMirror((m) => !m)}
              className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center ${
                mirror ? "bg-[#C4FF00] text-[#050505]" : "bg-[#050505] text-[#9A9A9A]"
              }`}
            >
              <FlipHorizontal2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2 flex-1">
            <span className="text-[12px] text-[#9A9A9A] shrink-0">السرعة</span>
            <input
              type="range"
              min={1}
              max={5}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="سرعة التمرير"
              className="w-full accent-[#C4FF00]"
            />
          </div>
          <span className="text-[12px] text-[#9A9A9A] font-display shrink-0">
            ~{formatDurationArabic(readiness.estimatedSeconds)} · {filmedCount}/{ws.scriptBlocks.length} اتصوّر
          </span>
        </div>
      </section>

      {/* شاشة القراءة السوداء عالية التباين */}
      <div
        ref={scrollRef}
        className="rounded-[24px] bg-[#050505] border border-[#2A2A2A] px-5 py-6 max-h-[58vh] overflow-y-auto space-y-6"
        style={{ transform: mirror ? "scaleX(-1)" : undefined }}
      >
        {!hasContent ? (
          <div className="text-center py-10 space-y-2">
            <p className="text-[16px] font-bold text-[#FFFFFF]">لسه مفيش سكريبت تقرأه</p>
            <p className="text-[13px] text-[#9A9A9A]">
              ارجع لـ «غرفة التفكير» وعلّم جملك كـ «مقدمة» أو «سكريبت» وهتظهر هنا فوراً بخط كبير.
            </p>
          </div>
        ) : (
          <>
            {ws.hook.trim() && (
              <div className="space-y-2 pb-4 border-b border-[#2A2A2A]">
                <Badge tone="volt">المقدمة (أول 5 ثواني)</Badge>
                <p
                  className="font-bold text-[#C4FF00] leading-[1.6]"
                  style={{ fontSize }}
                >
                  {ws.hook}
                </p>
              </div>
            )}

            {ws.scriptBlocks.map((b, i) => {
              const isBroll = b.kind === "broll";
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...ws,
                      scriptBlocks: ws.scriptBlocks.map((x) =>
                        x.id === b.id ? { ...x, filmed: !x.filmed } : x
                      ),
                    })
                  }
                  className={`w-full text-right space-y-2 pb-4 border-b border-[#2A2A2A]/70 transition-opacity ${
                    b.filmed ? "opacity-40" : "opacity-100"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={isBroll ? "amber" : b.kind === "cta" ? "volt" : "neutral"}>
                      {isBroll
                        ? "لقطة بصرية"
                        : b.kind === "cta"
                          ? "دعوة تفاعل"
                          : b.kind === "proof"
                            ? "إثبات"
                            : `فقرة ${i + 1}`}
                    </Badge>
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#9A9A9A]">
                      <CheckCircle2
                        className={`w-4 h-4 ${b.filmed ? "text-[#00BB7F]" : "text-[#3A3A3A]"}`}
                      />
                      {b.filmed ? "اتصوّرت" : "اضغط لما تتصوّر"}
                    </span>
                  </div>
                  <p
                    className={`font-semibold leading-[1.6] ${
                      isBroll ? "text-[#F99C00]" : "text-[#FFFFFF]"
                    }`}
                    style={{ fontSize: isBroll ? Math.max(18, fontSize - 4) : fontSize }}
                  >
                    {b.text}
                  </p>
                </button>
              );
            })}
          </>
        )}
      </div>

      {/* نسخ ملف الفيديو كامل */}
      <button
        type="button"
        onClick={handleCopyAll}
        className="w-full min-h-[48px] px-4 rounded-full bg-[#1D1D1D] border border-[#3A3A3A] text-[#FFFFFF] text-[14px] font-bold flex items-center justify-center gap-2"
      >
        <Copy className="w-4 h-4 text-[#C4FF00]" />
        <span>نسخ ملف الفيديو كامل (عنوان + سكريبت + وصف)</span>
      </button>
    </div>
  );
}
