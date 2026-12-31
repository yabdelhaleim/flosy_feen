"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createWorkspace } from "@/lib/videoWorkspace";
import { Badge, RingGauge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Copy,
  ListOrdered,
  Mic,
  Target,
  Type,
} from "lucide-react";

export interface StrategyBrief {
  topic_label?: string;
  target_format?: string;
  duration_bucket?: string;
  angle_tag?: string;
  angle_label?: string;
  hook_pattern?: string;
  primary_title: string;
  title_candidates_json?: { title: string; score?: number; reasons?: string[] }[];
  script_outline_json?: string[];
  opportunity_score?: number;
  brief_rank_score?: number;
  preference_weight?: number | null;
  channel_affinity?: number | null;
  confidence_score?: number;
  demand_gated?: boolean;
  novelty_status?: string;
  reasons_json?: string[];
  strategy_version?: string;
}

const NOVELTY_META: Record<string, { label: string; tone: "emerald" | "neutral" | "amber" }> = {
  fresh_topic: { label: "موضوع جديد", tone: "emerald" },
  fresh_angle: { label: "زاوية جديدة", tone: "neutral" },
  repeated_angle: { label: "اتغطّى قبل كده", tone: "amber" },
};

export function StrategyBriefCard({
  brief,
  saving,
  converting,
  saved,
  onSave,
  onConvert,
  onTestTitle,
  onCopyTitle,
}: {
  brief: StrategyBrief;
  saving?: boolean;
  converting?: boolean;
  saved?: boolean;
  onSave: () => void;
  onConvert: () => void;
  onTestTitle?: (title: string) => void;
  onCopyTitle?: (title: string) => void;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [copiedTitle, setCopiedTitle] = useState<string | null>(null);

  const handleOpenRoom = () => {
    const ws = createWorkspace({
      name: brief.primary_title,
      approvedTitle: brief.primary_title,
      format: brief.target_format === "short" || brief.target_format === "shorts" ? "short" : "long",
      hook: brief.hook_pattern,
      altTitles: Array.isArray(brief.title_candidates_json)
        ? brief.title_candidates_json.map((c) => ({ title: c.title, score: c.score }))
        : undefined,
      scriptOutline: Array.isArray(brief.script_outline_json)
        ? brief.script_outline_json
        : undefined,
    });
    router.push(`/videos/${ws.id}`);
  };

  const oppScore = Number(brief.opportunity_score ?? 0);
  const confScore = Number(brief.confidence_score ?? 0);
  const novelty = brief.novelty_status ? NOVELTY_META[brief.novelty_status] : null;
  const altTitles = Array.isArray(brief.title_candidates_json) ? brief.title_candidates_json : [];
  const outline = Array.isArray(brief.script_outline_json) ? brief.script_outline_json : [];
  const reasons = Array.isArray(brief.reasons_json) ? brief.reasons_json : [];
  const hasDetails = altTitles.length > 0 || outline.length > 0 || reasons.length > 0;
  const formatLabel =
    brief.target_format === "short" || brief.target_format === "shorts" ? "قصير" : "طويل";

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTitle(text);
      onCopyTitle?.(text);
      setTimeout(() => setCopiedTitle(null), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <article className="vanta-bento-tile bg-[#141414] animate-rise">
      {/* النصف العلوي: الشارات والعنوان + مقياس القوة */}
      <div className="bg-[#1D1D1D] px-4 pt-4 pb-3 flex items-start justify-between gap-3">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {brief.angle_label && <Badge tone="volt">{brief.angle_label}</Badge>}
            <Badge tone="neutral">{brief.duration_bucket || formatLabel}</Badge>
            {novelty && <Badge tone={novelty.tone}>{novelty.label}</Badge>}
          </div>
          <h4 className="text-[16px] font-bold text-[#FFFFFF] leading-snug">
            {brief.primary_title}
          </h4>
        </div>

        <RingGauge
          value={oppScore}
          max={99}
          size={58}
          strokeWidth={5}
          color={oppScore >= 70 ? "#C4FF00" : oppScore >= 45 ? "#F99C00" : "#9A9A9A"}
          label={String(Math.round(oppScore))}
          sublabel="فرصة"
        />
      </div>

      <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={16} />

      {/* النصف السفلي: البداية المقترحة + الأزرار + تفاصيل عند الطلب */}
      <div className="bg-[#141414] px-4 pb-4 pt-1 space-y-3">
        {brief.hook_pattern && (
          <div className="flex items-start gap-2.5 text-[14px] text-[#FFFFFF]">
            <Mic className="w-4 h-4 text-[#C4FF00] shrink-0 mt-1" />
            <div className="min-w-0">
              <span className="text-[12px] font-semibold text-[#9A9A9A] block">جملة البداية</span>
              <p className="text-[14px] font-medium leading-relaxed">{brief.hook_pattern}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#9A9A9A]">
          <span>
            ثقة البيانات: <bdi className="text-[#FFFFFF] font-display">{Math.round(confScore)}%</bdi>
          </span>
          {brief.channel_affinity !== undefined && brief.channel_affinity !== null && (
            <span>
              · قريبة لقناتك:{" "}
              <bdi className="text-[#00BB7F] font-display">
                {Math.round(Number(brief.channel_affinity) * 100)}%
              </bdi>
            </span>
          )}
        </div>

        {hasDetails && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#050505] text-[13px] font-semibold text-[#9A9A9A] hover:text-[#FFFFFF] flex items-center justify-between transition-colors"
          >
            <span>
              {expanded
                ? "إخفاء خطة الفيديو والعناوين البديلة"
                : `تفاصيل الخطة (${altTitles.length} عنوان · ${outline.length} خطوة)`}
            </span>
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        )}

        {expanded && (
          <div className="space-y-3 pt-1 animate-fadeIn">
            {altTitles.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#C4FF00]">
                  <Type className="w-4 h-4" />
                  <span>عناوين بديلة (اضغط للنسخ)</span>
                </div>
                {altTitles.map((cand, i) => {
                  const isCopied = copiedTitle === cand.title;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleCopy(cand.title)}
                      className="w-full min-h-[44px] text-right rounded-[12px] bg-[#050505] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <span className="text-[14px] font-medium text-[#FFFFFF] leading-snug">
                        {cand.title}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {cand.score !== undefined && (
                          <bdi className="text-[12px] font-bold font-display text-[#C4FF00]">
                            {cand.score}/99
                          </bdi>
                        )}
                        {isCopied ? (
                          <Check className="w-4 h-4 text-[#00BB7F]" />
                        ) : (
                          <Copy className="w-4 h-4 text-[#9A9A9A]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {outline.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#C4FF00]">
                  <ListOrdered className="w-4 h-4" />
                  <span>هيكل الفيديو المقترح</span>
                </div>
                <ol className="space-y-1.5">
                  {outline.map((step, i) => (
                    <li
                      key={i}
                      className="rounded-[12px] bg-[#050505] px-3 py-2.5 flex items-start gap-2.5 text-[14px] text-[#FFFFFF] leading-relaxed"
                    >
                      <span className="w-5 h-5 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[12px] font-bold font-display flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {reasons.length > 0 && (
              <div className="rounded-[12px] bg-[#050505] px-3 py-2.5 space-y-1">
                <span className="text-[12px] font-semibold text-[#9A9A9A] block">
                  ليه الفكرة دي قوية؟
                </span>
                <ul className="space-y-1 text-[13px] text-[#FFFFFF] leading-relaxed">
                  {reasons.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleOpenRoom}
            className="w-full min-h-[44px] px-3 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center justify-center gap-1.5"
          >
            <Clapperboard className="w-4 h-4" />
            <span>افتح غرفة الفيديو (تفكير + سكريبت + تصوير)</span>
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onSave}
              disabled={saving || saved}
              className={`min-h-[44px] px-2 rounded-full text-[12px] font-bold flex items-center justify-center gap-1 transition-colors ${
                saved
                  ? "bg-[#00BB7F]/15 text-[#00BB7F]"
                  : "bg-[#1D1D1D] text-[#FFFFFF] hover:bg-[#2A2A2A]"
              }`}
            >
              {saved ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
              <span>{saved ? "محفوظة" : saving ? "..." : "حفظ"}</span>
            </button>

            {onTestTitle && (
              <button
                type="button"
                onClick={() => onTestTitle(brief.primary_title)}
                className="min-h-[44px] px-2 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[12px] font-bold flex items-center justify-center"
              >
                اختبر العنوان
              </button>
            )}

            <button
              type="button"
              onClick={onConvert}
              disabled={converting}
              className={`${onTestTitle ? "" : "col-span-2"} min-h-[44px] px-2 rounded-full bg-[#1D1D1D] border border-[#3A3A3A] text-[#FFFFFF] text-[12px] font-bold flex items-center justify-center gap-1 disabled:opacity-50`}
            >
              <Target className="w-4 h-4 stroke-[2.2]" />
              <span>{converting ? "..." : "حوّل لخطة"}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
