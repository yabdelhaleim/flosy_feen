"use client";

import { useState } from "react";
import { Badge, RingGauge } from "@/components/ui";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ListOrdered,
  Mic,
  Sparkles,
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

const NOVELTY_META: Record<string, { label: string; tone: "emerald" | "sky" | "amber" | "neutral" }> = {
  fresh_topic: { label: "موضوع جديد", tone: "emerald" },
  fresh_angle: { label: "زاوية جديدة", tone: "sky" },
  repeated_angle: { label: "مغطى سابقاً", tone: "amber" },
};

export function StrategyBriefCard({
  brief,
  saving,
  converting,
  saved,
  onSave,
  onConvert,
  onCopyTitle,
}: {
  brief: StrategyBrief;
  saving?: boolean;
  converting?: boolean;
  saved?: boolean;
  onSave: () => void;
  onConvert: () => void;
  onCopyTitle?: (title: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copiedTitle, setCopiedTitle] = useState<string | null>(null);

  const oppScore = Number(brief.opportunity_score ?? 0);
  const confScore = Number(brief.confidence_score ?? 0);
  const novelty = brief.novelty_status ? NOVELTY_META[brief.novelty_status] : null;
  const altTitles = Array.isArray(brief.title_candidates_json) ? brief.title_candidates_json : [];
  const outline = Array.isArray(brief.script_outline_json) ? brief.script_outline_json : [];
  const reasons = Array.isArray(brief.reasons_json) ? brief.reasons_json : [];
  const hasDetails = altTitles.length > 0 || outline.length > 0 || reasons.length > 0;

  const formatLabel =
    brief.target_format === "short" || brief.target_format === "shorts" ? "شورتس" : "فيديو طويل";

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
    <article className="vanta-surface-card p-4 space-y-3 animate-rise">
      {/* السطر العلوي: الشارات + مقياس الفرصة الدائري */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-2 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {brief.angle_label && <Badge tone="volt">{brief.angle_label}</Badge>}
            <Badge tone="neutral">{brief.duration_bucket || formatLabel}</Badge>
            {novelty && <Badge tone={novelty.tone}>{novelty.label}</Badge>}
            {brief.demand_gated && <Badge tone="amber">طلب محدود</Badge>}
          </div>
          <h4 className="text-[15px] font-bold text-[#FFFFFF] leading-snug">{brief.primary_title}</h4>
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

      {/* هوك البداية */}
      {brief.hook_pattern && (
        <div className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] px-3 py-2.5 flex items-start gap-2.5">
          <div className="w-6 h-6 rounded-[8px] bg-[#C4FF00]/12 text-[#C4FF00] flex items-center justify-center shrink-0 mt-0.5">
            <Mic className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <span className="text-[11px] font-bold text-[#9A9A9A] block">جملة البداية (Hook)</span>
            <p className="text-[12px] font-semibold text-[#EDEDED] leading-relaxed mt-0.5">
              {brief.hook_pattern}
            </p>
          </div>
        </div>
      )}

      {/* مؤشرات التقييم الشفافة */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#9A9A9A]">
        <span className="px-2 py-0.5 rounded-[8px] bg-[#0F0F0F] border border-[#232323]">
          الثقة: <bdi className="text-[#FFFFFF] font-display">{Math.round(confScore)}%</bdi>
        </span>
        {brief.brief_rank_score !== undefined && brief.brief_rank_score !== null && (
          <span className="px-2 py-0.5 rounded-[8px] bg-[#0F0F0F] border border-[#232323]">
            ترتيب الخطة:{" "}
            <bdi className="text-[#C4FF00] font-display">
              {Number(brief.brief_rank_score).toFixed(1)}
            </bdi>
          </span>
        )}
        {brief.channel_affinity !== undefined && brief.channel_affinity !== null && (
          <span className="px-2 py-0.5 rounded-[8px] bg-[#0F0F0F] border border-[#232323]">
            قربها لقناتك:{" "}
            <bdi className="text-[#34D399] font-display">
              {Math.round(Number(brief.channel_affinity) * 100)}%
            </bdi>
          </span>
        )}
        {brief.preference_weight !== undefined &&
          brief.preference_weight !== null &&
          Math.abs(Number(brief.preference_weight) - 1) >= 0.05 && (
            <span className="px-2 py-0.5 rounded-[8px] bg-[#0F0F0F] border border-[#232323]">
              تفضيلك:{" "}
              <bdi className="text-[#7DD3FC] font-display">
                {Number(brief.preference_weight).toFixed(2)}x
              </bdi>
            </span>
          )}
      </div>

      {/* زر عرض التفاصيل */}
      {hasDetails && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="w-full py-2 px-3 rounded-[10px] bg-[#0E0E0E] border border-[#242424] hover:border-[#3A3A3A] text-[12px] font-bold text-[#CCCCCC] flex items-center justify-between transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#C4FF00]" />
            <span>
              {expanded
                ? "إخفاء خط السكريبت والعناوين البديلة"
                : `عرض التفاصيل (${altTitles.length} عنوان · ${outline.length} خطوة)`}
            </span>
          </span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      )}

      {expanded && (
        <div className="space-y-3 pt-1 animate-fadeIn">
          {altTitles.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#C4FF00]">
                <Type className="w-3.5 h-3.5" />
                <span>عناوين بديلة مقترحة (اضغط للنسخ)</span>
              </div>
              <div className="space-y-1.5">
                {altTitles.map((cand, i) => {
                  const isCopied = copiedTitle === cand.title;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleCopy(cand.title)}
                      className="w-full text-right rounded-[10px] bg-[#0B0B0B] border border-[#242424] hover:border-[#C4FF00]/50 px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="text-[12px] font-semibold text-[#FFFFFF] leading-snug">
                        {cand.title}
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {cand.score !== undefined && (
                          <bdi className="text-[11px] font-bold font-display text-[#C4FF00]">
                            {cand.score}/99
                          </bdi>
                        )}
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#7A7A7A]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {outline.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#C4FF00]">
                <ListOrdered className="w-3.5 h-3.5" />
                <span>هيكل الفيديو المقترح</span>
              </div>
              <ol className="space-y-1.5">
                {outline.map((step, i) => (
                  <li
                    key={i}
                    className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2 flex items-start gap-2.5 text-[12px] text-[#E5E5E5] leading-relaxed"
                  >
                    <span className="w-5 h-5 rounded-[6px] bg-[#1D1D1D] text-[#C4FF00] text-[11px] font-black font-display flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {reasons.length > 0 && (
            <div className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2.5 space-y-1">
              <span className="text-[11px] font-bold text-[#9A9A9A] block">ليه الفكرة دي واخدة التقييم ده؟</span>
              <ul className="space-y-1 text-[11px] text-[#CCCCCC] leading-relaxed">
                {reasons.map((r, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="text-[#C4FF00] mt-0.5">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* أزرار الإجراء */}
      <div className="grid grid-cols-3 gap-2 pt-0.5">
        <button
          type="button"
          onClick={onSave}
          disabled={saving || saved}
          className={`min-h-[42px] px-3 rounded-[10px] border text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
            saved
              ? "bg-[#00BB7F]/12 border-[#00BB7F]/40 text-[#34D399]"
              : "bg-[#0B0B0B] border-[#2E2E2E] hover:border-[#C4FF00]/60 text-[#FFFFFF]"
          }`}
        >
          {saved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
          <span>{saved ? "اتحفظت" : saving ? "جاري..." : "حفظ"}</span>
        </button>

        <button
          type="button"
          onClick={onConvert}
          disabled={converting}
          className="col-span-2 min-h-[42px] px-3 rounded-[10px] bg-[#C4FF00] hover:bg-[#D4FF33] text-[#050505] text-[12px] font-black flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <Target className="w-4 h-4 stroke-[2.5]" />
          <span>{converting ? "جاري التحويل..." : "حوّل لخطة عمل"}</span>
        </button>
      </div>
    </article>
  );
}
