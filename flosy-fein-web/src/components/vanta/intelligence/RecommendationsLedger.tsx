"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createWorkspace } from "@/lib/videoWorkspace";
import { Badge, EmptyState } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { CheckCircle2, Clapperboard, RefreshCw, SearchCheck, Target, X } from "lucide-react";

const STATUS_TABS = [
  { id: "saved", label: "المحفوظة" },
  { id: "goal_created", label: "في خطتي" },
  { id: "published", label: "منشورة" },
  { id: "rejected", label: "المتجاهَلة" },
];

const REJECT_REASONS = [
  { value: "not_my_style", label: "مش أسلوبي" },
  { value: "already_covered", label: "غطيته قبل كده" },
  { value: "low_timing_fit", label: "توقيت غير مناسب" },
  { value: "too_difficult", label: "صعب حالياً" },
];

const REJECT_LABEL_MAP: Record<string, string> = Object.fromEntries(
  REJECT_REASONS.map((r) => [r.value, r.label])
);

export function RecommendationsLedger({
  activeStatus,
  onStatusChange,
  recommendations,
  feedbackSummary,
  busyKey,
  scanning,
  onScanMatches,
  onConfirmMatch,
  onDismissMatch,
  onConvertRec,
  onRejectRec,
  onMakePartTwo,
}: {
  activeStatus: string;
  onStatusChange: (status: string) => void;
  recommendations: any[];
  feedbackSummary: any;
  busyKey: string | null;
  scanning: boolean;
  onScanMatches: () => void;
  onConfirmMatch: (recId: number, contentItemId: number) => void;
  onDismissMatch: (recId: number) => void;
  onConvertRec: (recId: number) => void;
  onRejectRec: (recId: number, reason: string) => void;
  onMakePartTwo?: (topic: string) => void;
}) {
  const router = useRouter();
  const [rejectReasonById, setRejectReasonById] = useState<Record<number, string>>({});

  const openRecInRoom = (rec: any) => {
    const title = rec.edited_title || rec.title_candidates_json?.[0]?.title || rec.topic_label || "";
    const ws = createWorkspace({
      name: title,
      approvedTitle: title,
      format: rec.target_format === "short" ? "short" : "long",
      hook: rec.hook_pattern,
      altTitles: Array.isArray(rec.title_candidates_json)
        ? rec.title_candidates_json.map((c: any) => ({ title: c.title, score: c.score }))
        : undefined,
      scriptOutline: Array.isArray(rec.script_outline_json) ? rec.script_outline_json : undefined,
      sourceRecId: rec.id,
    });
    router.push(`/videos/${ws.id}`);
  };

  const pending = feedbackSummary?.pending_confirmations || [];
  const prefs = feedbackSummary?.preferences;
  const outcomes = feedbackSummary?.audience_outcomes;
  const recentOutcomes = outcomes?.recent_outcomes || [];

  return (
    <div className="space-y-3.5">
      {/* تأكيد الفيديوهات المنشورة */}
      {pending.length > 0 && (
        <section className="vanta-bento-tile bg-[#141414]">
          <div className="bg-[#C4FF00] text-[#050505] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold">هل دي فيديوهاتك المنشورة؟</h3>
            <span className="text-[12px] font-bold font-display">{pending.length} للمراجعة</span>
          </div>
          <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />
          <div className="p-4 pt-1 space-y-2.5">
            {pending.map((rec: any) => {
              const cand = rec.candidate_match_ids_json?.[0];
              if (!cand) return null;
              return (
                <div key={rec.id} className="rounded-[16px] bg-[#050505] p-3 space-y-2.5">
                  <p className="text-[12px] text-[#9A9A9A]">
                    الفكرة: <span className="text-[#FFFFFF] font-semibold">{rec.edited_title || rec.topic_label}</span>
                  </p>
                  <p className="text-[15px] font-bold text-[#C4FF00]">{cand.title}</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onDismissMatch(rec.id)}
                      disabled={busyKey === `dismiss-${rec.id}`}
                      className="min-h-[44px] rounded-full bg-[#1D1D1D] text-[13px] font-semibold text-[#9A9A9A] flex items-center justify-center gap-1"
                    >
                      <X className="w-4 h-4" />
                      <span>لأ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmMatch(rec.id, cand.content_item_id)}
                      disabled={busyKey === `match-${rec.id}`}
                      className="col-span-2 min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] text-[14px] font-bold flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>أيوه ده الفيديو</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ملخص صغير: اختيارك vs نتيجة الجمهور */}
      <div className="grid grid-cols-2 gap-3">
        <div className="vanta-bento-tile bg-[#141414] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[12px] font-semibold text-[#9A9A9A]">نسبة قبولك</span>
            <button
              type="button"
              onClick={onScanMatches}
              disabled={scanning}
              aria-label="فحص الفيديوهات المنشورة"
              className="w-[44px] h-[44px] -m-2 flex items-center justify-center text-[#C4FF00]"
            >
              <RefreshCw className={`w-4 h-4 ${scanning ? "animate-spin" : ""}`} />
            </button>
          </div>
          <bdi className="block text-[24px] font-bold font-display text-[#FFFFFF] leading-none">
            {prefs?.acceptance_rate !== null && prefs?.acceptance_rate !== undefined
              ? `${Math.round(prefs.acceptance_rate * 100)}%`
              : "—"}
          </bdi>
          <p className="text-[12px] text-[#9A9A9A]">
            {prefs?.accepted_count ?? 0} مقبولة · {prefs?.rejected_count ?? 0} متجاهَلة
          </p>
        </div>

        <div className="vanta-bento-tile bg-[#1D1D1D] p-3.5 space-y-2">
          <span className="text-[12px] font-semibold text-[#9A9A9A] block">نجاح بعد 7 أيام</span>
          <bdi className="block text-[24px] font-bold font-display text-[#C4FF00] leading-none">
            {outcomes?.win_rate !== null && outcomes?.win_rate !== undefined
              ? `${Math.round(outcomes.win_rate * 100)}%`
              : "—"}
          </bdi>
          <p className="text-[12px] text-[#9A9A9A]">
            {outcomes?.evaluated_count > 0
              ? `${outcomes.evaluated_count} فيديو اتقاس`
              : "لسه ما اتقاسش"}
          </p>
        </div>
      </div>

      {recentOutcomes.length > 0 && (
        <div className="vanta-tonal-card p-4 space-y-2">
          <span className="text-[13px] font-bold text-[#FFFFFF] block">أحدث النتائج المقاسة</span>
          {recentOutcomes.slice(0, 4).map((o: any) => (
            <div
              key={o.id}
              className="rounded-[12px] bg-[#050505] px-3 py-2.5 flex items-center justify-between gap-2 text-[13px]"
            >
              <span className="font-medium text-[#FFFFFF] truncate flex-1">{o.title}</span>
              <span
                className={`font-bold shrink-0 ${
                  Number(o.actual_z_log_7d ?? 0) >= 0 ? "text-[#00BB7F]" : "text-[#FF2357]"
                }`}
              >
                {Number(o.actual_z_log_7d ?? 0) >= 0 ? "فوق المتوسط" : "أقل من المتوسط"}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* فلاتر السجل */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {STATUS_TABS.map((t) => {
          const active = activeStatus === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onStatusChange(t.id)}
              className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold shrink-0 transition-colors ${
                active ? "bg-[#C4FF00] text-[#050505]" : "bg-[#141414] text-[#9A9A9A]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {recommendations.length === 0 ? (
        <EmptyState
          icon={<SearchCheck className="w-8 h-8" />}
          title="السجل فاضي هنا"
          description="ابحث عن فكرة فوق واحفظها عشان تتابعها وتشوف نتيجتها بعد النشر."
        />
      ) : (
        <div className="space-y-3">
          {recommendations.map((rec: any) => (
            <article key={rec.id} className="vanta-tonal-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec.target_format && (
                      <Badge tone="neutral">
                        {rec.target_format === "short" ? "قصير" : "طويل"}
                      </Badge>
                    )}
                    {rec.status === "published" && <Badge tone="emerald">منشورة</Badge>}
                    {rec.status === "goal_created" && <Badge tone="volt">في خطتي</Badge>}
                    {rec.status === "rejected" && (
                      <Badge tone="rose">
                        {REJECT_LABEL_MAP[rec.rejection_reason] || "متجاهَلة"}
                      </Badge>
                    )}
                  </div>
                  <h4 className="text-[15px] font-bold text-[#FFFFFF] leading-snug">
                    {rec.edited_title || rec.title_candidates_json?.[0]?.title || rec.topic_label}
                  </h4>
                </div>
                {rec.opportunity_score !== null && rec.opportunity_score !== undefined && (
                  <Badge tone="volt" className="font-display">
                    {rec.opportunity_score}/99
                  </Badge>
                )}
              </div>

              {(activeStatus === "saved" || activeStatus === "goal_created") && (
                <button
                  type="button"
                  onClick={() => openRecInRoom(rec)}
                  className="w-full min-h-[44px] rounded-full bg-[#1D1D1D] border border-[#C4FF00]/40 text-[#C4FF00] text-[13px] font-bold flex items-center justify-center gap-1.5"
                >
                  <Clapperboard className="w-4 h-4" />
                  <span>افتح غرفة الفيديو</span>
                </button>
              )}

              {activeStatus === "saved" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onConvertRec(rec.id)}
                    disabled={busyKey === `goal-${rec.id}`}
                    className="flex-1 min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <Target className="w-4 h-4 stroke-[2.4]" />
                    <span>{busyKey === `goal-${rec.id}` ? "جاري..." : "حوّل لخطة"}</span>
                  </button>

                  <select
                    aria-label="سبب التجاهل"
                    value={rejectReasonById[rec.id] || "not_my_style"}
                    onChange={(e) =>
                      setRejectReasonById((prev) => ({ ...prev, [rec.id]: e.target.value }))
                    }
                    className="min-h-[44px] bg-[#050505] rounded-full px-3 text-[12px] font-semibold text-[#9A9A9A] outline-none"
                  >
                    {REJECT_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      onRejectRec(rec.id, rejectReasonById[rec.id] || "not_my_style")
                    }
                    disabled={busyKey === `rej-${rec.id}`}
                    className="min-h-[44px] px-3.5 rounded-full bg-[#1D1D1D] text-[13px] font-semibold text-[#9A9A9A]"
                  >
                    تجاهل
                  </button>
                </div>
              )}

              {rec.actual_z_log_7d !== null && rec.actual_z_log_7d !== undefined && (
                <div className="space-y-2 pt-2 border-t border-[#2A2A2A]/70">
                  <div className="flex items-center justify-between text-[12px] font-semibold text-[#9A9A9A]">
                    <span>نتيجة الفيديو بعد 7 أيام</span>
                    <span
                      className={
                        Number(rec.actual_z_log_7d) >= 0 ? "text-[#00BB7F]" : "text-[#FF2357]"
                      }
                    >
                      {Number(rec.actual_z_log_7d) >= 0 ? "أداء قوي" : "أقل من المعتاد"}
                    </span>
                  </div>
                  {Number(rec.actual_z_log_7d) >= 0 && onMakePartTwo && (
                    <button
                      type="button"
                      onClick={() => onMakePartTwo(rec.topic_label || rec.edited_title || "")}
                      className="w-full min-h-[44px] rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[13px] font-bold"
                    >
                      اعمل جزء تاني من الفكرة دي
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
