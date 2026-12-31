"use client";

import { useState } from "react";
import {
  PLATFORM_LABELS_AR,
  type VideoTitleVariant,
  type VideoWorkspace,
} from "@/lib/videoWorkspace";
import { Badge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { Check, ImagePlus, Plus, Smartphone, Trash2 } from "lucide-react";

const THUMB_STYLES: Record<
  NonNullable<VideoTitleVariant["thumbBg"]>,
  { label: string; bg: string; fg: string; accent: string }
> = {
  volt: { label: "فسفوري", bg: "#C4FF00", fg: "#050505", accent: "#050505" },
  dark: { label: "داكن", bg: "#141414", fg: "#FFFFFF", accent: "#C4FF00" },
  emerald: { label: "زمردي", bg: "#00BB7F", fg: "#050505", accent: "#FFFFFF" },
  rose: { label: "قرمزي", bg: "#FF2357", fg: "#FFFFFF", accent: "#FFFFFF" },
  slate: { label: "رمادي", bg: "#2A2A2A", fg: "#FFFFFF", accent: "#C4FF00" },
};

/**
 * معاينة حقيقية لشكل الفيديو على شاشة موبايل (A/B العنوان + الصورة المصغّرة)
 * 100% داخل المتصفح — تقدر تقارن أكتر من نسخة وتختار الأقوى قبل التصوير
 */
export function ThumbnailPreviewCard({
  ws,
  onChange,
  onScoreVariant,
  scoringId,
}: {
  ws: VideoWorkspace;
  onChange: (next: VideoWorkspace) => void;
  onScoreVariant: (variant: VideoTitleVariant) => void;
  scoringId?: string | null;
}) {
  const [newVariantText, setNewVariantText] = useState("");
  const isShort = ws.format === "short";

  const variants: VideoTitleVariant[] =
    ws.altTitles.length > 0
      ? ws.altTitles
      : ws.approvedTitle
        ? [{ id: "temp", text: ws.approvedTitle, thumbBg: "volt", thumbText: "" }]
        : [];

  const active = variants.find((v) => v.id === ws.activeVariantId) || variants[0];

  const handleSelectActive = (v: VideoTitleVariant) => {
    onChange({
      ...ws,
      activeVariantId: v.id,
      approvedTitle: v.text,
      titleScore: v.score,
    });
  };

  const handleAddVariant = () => {
    const clean = newVariantText.trim();
    if (!clean) return;
    const id = `t_${Date.now().toString(36)}`;
    const nextVar: VideoTitleVariant = {
      id,
      text: clean,
      thumbBg: variants.length % 2 === 0 ? "volt" : "dark",
      thumbText: clean.split(/\s+/).slice(0, 3).join(" "),
    };
    onChange({
      ...ws,
      altTitles: [...ws.altTitles, nextVar],
      activeVariantId: id,
      approvedTitle: ws.approvedTitle || clean,
    });
    setNewVariantText("");
  };

  const handleUpdateVariant = (id: string, patch: Partial<VideoTitleVariant>) => {
    const next = ws.altTitles.map((v) => (v.id === id ? { ...v, ...patch } : v));
    onChange({ ...ws, altTitles: next });
  };

  const handleDeleteVariant = (id: string) => {
    const next = ws.altTitles.filter((v) => v.id !== id);
    const fallback = next[0];
    onChange({
      ...ws,
      altTitles: next,
      activeVariantId: ws.activeVariantId === id ? fallback?.id : ws.activeVariantId,
      approvedTitle: ws.activeVariantId === id ? fallback?.text || "" : ws.approvedTitle,
      titleScore: ws.activeVariantId === id ? fallback?.score : ws.titleScore,
    });
  };

  const handleUploadImage = (id: string, file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        handleUpdateVariant(id, { thumbDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="vanta-bento-tile bg-[#141414]">
      <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="w-4 h-4 text-[#C4FF00] shrink-0" />
          <div>
            <h3 className="text-[15px] font-bold text-[#FFFFFF]">معاينة العنوان والصورة (A/B)</h3>
            <p className="text-[12px] text-[#9A9A9A]">شوف شكله على موبايل المشاهد قبل النشر</p>
          </div>
        </div>
        <Badge tone="neutral">{PLATFORM_LABELS_AR[ws.platform]}</Badge>
      </div>
      <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />

      <div className="p-4 pt-1 space-y-3.5">
        {/* إضافة نسخة بديلة للمقارنة */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newVariantText}
            onChange={(e) => setNewVariantText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAddVariant()}
            placeholder="أضف عنوان تاني للمقارنة..."
            className="clean-input flex-1 min-h-[44px] px-3 text-[14px]"
          />
          <button
            type="button"
            onClick={handleAddVariant}
            aria-label="إضافة عنوان للمقارنة"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>

        {/* المعاينة الحية */}
        {active ? (
          <div className="space-y-3">
            {/* شكل البطاقة كما يراها المشاهد */}
            <div className="rounded-[18px] bg-[#050505] p-3 space-y-2.5 border border-[#2A2A2A]/70">
              <div
                className={`relative w-full overflow-hidden rounded-[14px] flex items-center justify-center p-4 text-center ${
                  isShort ? "aspect-[9/14] max-w-[200px] mx-auto" : "aspect-[16/9]"
                }`}
                style={{
                  backgroundColor: THUMB_STYLES[active.thumbBg || "volt"].bg,
                  color: THUMB_STYLES[active.thumbBg || "volt"].fg,
                }}
              >
                {active.thumbDataUrl ? (
                  <>
                    <img
                      src={active.thumbDataUrl}
                      alt="معاينة الصورة المصغّرة"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    {active.thumbText && (
                      <div className="absolute inset-0 bg-[#050505]/35 flex items-center justify-center p-3">
                        <span className="text-[22px] font-black leading-tight text-[#FFFFFF] drop-shadow">
                          {active.thumbText}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-[22px] font-black leading-tight px-2">
                    {active.thumbText || "نص الصورة المصغّرة"}
                  </span>
                )}
                <span className="absolute bottom-2 left-2 rounded-[6px] bg-[#050505]/85 text-[#FFFFFF] text-[12px] font-bold font-display px-1.5 py-0.5">
                  {isShort ? "0:45" : "08:24"}
                </span>
              </div>

              <div className="flex items-start gap-2.5 px-0.5">
                <div className="w-9 h-9 rounded-full bg-[#1D1D1D] border border-[#2A2A2A] flex items-center justify-center text-[13px] font-bold text-[#C4FF00] shrink-0">
                  V
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[14px] font-bold text-[#FFFFFF] leading-snug line-clamp-2">
                    {active.text}
                  </p>
                  <p className="text-[12px] text-[#9A9A9A]">
                    قناتك · قبل ساعة · {active.text.length > (isShort ? 55 : 68) ? "⚠️ طويل (قد ينقطع)" : "✓ طول مناسب للموبايل"}
                  </p>
                </div>
              </div>
            </div>

            {/* تعديل نص وخلفية الصورة المصغّرة */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={active.thumbText || ""}
                  onChange={(e) => handleUpdateVariant(active.id, { thumbText: e.target.value })}
                  placeholder="نص الصورة المصغّرة (2–5 كلمات)..."
                  className="clean-input flex-1 min-h-[44px] px-3 text-[13px]"
                />
                <label className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0">
                  <ImagePlus className="w-4 h-4 text-[#C4FF00]" />
                  <span>صورة</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleUploadImage(active.id, e.target.files?.[0])}
                  />
                </label>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(Object.keys(THUMB_STYLES) as NonNullable<VideoTitleVariant["thumbBg"]>[]).map(
                  (key) => {
                    const st = THUMB_STYLES[key];
                    const selected = (active.thumbBg || "volt") === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleUpdateVariant(active.id, { thumbBg: key })}
                        className={`min-h-[44px] px-3 rounded-full text-[12px] font-bold flex items-center gap-1.5 shrink-0 border transition-colors ${
                          selected
                            ? "border-[#C4FF00] text-[#FFFFFF] bg-[#1D1D1D]"
                            : "border-transparent text-[#9A9A9A] bg-[#050505]"
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-[#3A3A3A]"
                          style={{ backgroundColor: st.bg }}
                        />
                        <span>{st.label}</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* قائمة مقارنة النسخ */}
            <div className="space-y-2 pt-1">
              {variants.map((v, i) => {
                const isSelected = v.id === active.id;
                const isApproved = v.text === ws.approvedTitle;
                return (
                  <div
                    key={v.id}
                    className={`rounded-[14px] p-3 space-y-2 transition-colors ${
                      isSelected ? "bg-[#1D1D1D] border border-[#C4FF00]/50" : "bg-[#050505]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectActive(v)}
                        className="text-right flex-1 min-w-0 space-y-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12px] font-bold text-[#9A9A9A] font-display">
                            نسخة {String.fromCharCode(65 + i)}
                          </span>
                          {isApproved && (
                            <Badge tone="volt">
                              <Check className="w-3 h-3" /> معتمد
                            </Badge>
                          )}
                          {v.score !== undefined && (
                            <bdi className="text-[12px] font-bold font-display text-[#00BB7F]">
                              {v.score}/99
                            </bdi>
                          )}
                        </div>
                        <p className="text-[14px] font-semibold text-[#FFFFFF] leading-snug">
                          {v.text}
                        </p>
                      </button>

                      {ws.altTitles.length > 1 && (
                        <button
                          type="button"
                          aria-label="حذف النسخة"
                          onClick={() => handleDeleteVariant(v.id)}
                          className="w-[44px] h-[44px] -m-1.5 flex items-center justify-center text-[#9A9A9A] hover:text-[#FF2357] shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onScoreVariant(v)}
                        disabled={scoringId === v.id}
                        className="flex-1 min-h-[44px] rounded-full bg-[#141414] border border-[#2A2A2A] text-[12px] font-bold text-[#C4FF00]"
                      >
                        {scoringId === v.id ? "جاري الفحص..." : "افحص القوة"}
                      </button>
                      {!isApproved && (
                        <button
                          type="button"
                          onClick={() => handleSelectActive(v)}
                          className="flex-1 min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] text-[12px] font-bold"
                        >
                          اعتمده
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-[13px] text-[#9A9A9A] text-center py-3">
            اكتب عنوان فوق أو ثبّت رسالة من «غرفة التفكير» كـ عنوان عشان تعاينه هنا.
          </p>
        )}
      </div>
    </section>
  );
}
