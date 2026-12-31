"use client";

import { useState } from "react";
import { Badge, Card, EmptyState, MetricTile, SectionHeader } from "@/components/ui";
import {
  BarChart3,
  CheckCircle2,
  Link2,
  RefreshCw,
  SearchCheck,
  Target,
  ThumbsUp,
  X,
} from "lucide-react";

const STATUS_TABS = [
  { id: "saved", label: "المحفوظة" },
  { id: "goal_created", label: "خطة فعّالة" },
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
}) {
  const [rejectReasonById, setRejectReasonById] = useState<Record<number, string>>({});

  const pending = feedbackSummary?.pending_confirmations || [];
  const prefs = feedbackSummary?.preferences;
  const outcomes = feedbackSummary?.audience_outcomes;
  const recentOutcomes = outcomes?.recent_outcomes || [];
  const angleEntries = Object.entries(prefs?.angle_weights || {}).slice(0, 4);
  const rejectEntries = Object.entries(prefs?.rejection_reasons || {}).slice(0, 3);

  return (
    <div className="space-y-4">
      {/* 1. تأكيد المطابقة المساعدة للفيديوهات المنشورة */}
      {pending.length > 0 && (
        <section className="vanta-hero-card p-4 space-y-3 animate-rise">
          <SectionHeader
            icon={<Link2 className="w-4 h-4" />}
            title="هل دي فيديوهاتك المنشورة؟"
            subtitle="تأكيد الربط يساعد VANTA يقيس النتيجة الفعلية بعد 7 أيام"
            action={<Badge tone="volt">{pending.length} للمراجعة</Badge>}
          />

          <div className="space-y-2.5">
            {pending.map((rec: any) => {
              const cand = rec.candidate_match_ids_json?.[0];
              if (!cand) return null;
              return (
                <div
                  key={rec.id}
                  className="rounded-[12px] bg-[#0B0B0B] border border-[#2A2A2A] p-3 space-y-2.5"
                >
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-[#9A9A9A] block">
                      التوصية: <span className="text-[#FFFFFF]">{rec.edited_title || rec.topic_label}</span>
                    </span>
                    <p className="text-[13px] font-bold text-[#C4FF00]">{cand.title}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onDismissMatch(rec.id)}
                      disabled={busyKey === `dismiss-${rec.id}`}
                      className="min-h-[38px] rounded-[10px] bg-[#161616] border border-[#2E2E2E] text-[12px] font-bold text-[#9A9A9A] hover:text-[#FFFFFF] flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>مش هو</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmMatch(rec.id, cand.content_item_id)}
                      disabled={busyKey === `match-${rec.id}`}
                      className="col-span-2 min-h-[38px] rounded-[10px] bg-[#C4FF00] text-[#050505] text-[12px] font-black flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>نعم، ده الفيديو</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. فصل صريح بين تفضيلات الصانع وأداء الجمهور الفعلي */}
      <div className="grid grid-cols-1 gap-3">
        <Card className="space-y-3 animate-rise">
          <SectionHeader
            icon={<ThumbsUp className="w-4 h-4" />}
            title="تفضيلاتك الشخصية (قراراتك)"
            subtitle="منفصلة عن تقييم الجمهور حتى لا يختلط ذوقك بأداء الفيديو"
            action={
              <button
                type="button"
                onClick={onScanMatches}
                disabled={scanning}
                className="h-[32px] px-2.5 rounded-[8px] bg-[#1A1A1A] border border-[#2E2E2E] hover:border-[#C4FF00]/60 text-[11px] font-bold text-[#C4FF00] flex items-center gap-1 transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${scanning ? "animate-spin" : ""}`} />
                <span>افحص المنشور</span>
              </button>
            }
          />

          <div className="grid grid-cols-3 gap-2">
            <MetricTile
              label="نسبة القبول"
              value={
                prefs?.acceptance_rate !== null && prefs?.acceptance_rate !== undefined
                  ? `${Math.round(prefs.acceptance_rate * 100)}%`
                  : "—"
              }
              accent
            />
            <MetricTile label="مقبولة" value={prefs?.accepted_count ?? 0} />
            <MetricTile label="متجاهَلة" value={prefs?.rejected_count ?? 0} />
          </div>

          {angleEntries.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {angleEntries.map(([angle, w]: [string, any]) => (
                <Badge key={angle} tone={Number(w) >= 1 ? "emerald" : "neutral"}>
                  {angle}: {Number(w).toFixed(2)}x
                </Badge>
              ))}
            </div>
          )}

          {rejectEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#9A9A9A]">
              <span className="font-bold">أبرز أسباب التجاهل:</span>
              {rejectEntries.map(([reason, count]: [string, any]) => (
                <span
                  key={reason}
                  className="px-2 py-0.5 rounded-[8px] bg-[#0B0B0B] border border-[#242424]"
                >
                  {REJECT_LABEL_MAP[reason] || reason} ({count})
                </span>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3 animate-rise">
          <SectionHeader
            icon={<BarChart3 className="w-4 h-4" />}
            title="أداء الجمهور الفعلي (بعد 7 أيام)"
            subtitle="يقارن التوقع المسبق بالنتيجة الحقيقية للفيديوهات المربوطة"
          />

          <div className="grid grid-cols-3 gap-2">
            <MetricTile
              label="نسبة النجاح"
              value={
                outcomes?.win_rate !== null && outcomes?.win_rate !== undefined
                  ? `${Math.round(outcomes.win_rate * 100)}%`
                  : "—"
              }
              accent
            />
            <MetricTile
              label="متوسط Z الفعلي"
              value={
                outcomes?.evaluated_count > 0 && outcomes?.avg_actual_z_log_7d !== null
                  ? Number(outcomes.avg_actual_z_log_7d).toFixed(2)
                  : "—"
              }
            />
            <MetricTile
              label="خطأ التوقع MAE"
              value={
                outcomes?.mae_prediction_error !== null && outcomes?.mae_prediction_error !== undefined
                  ? Number(outcomes.mae_prediction_error).toFixed(2)
                  : "—"
              }
            />
          </div>

          {recentOutcomes.length > 0 ? (
            <div className="space-y-1.5">
              {recentOutcomes.slice(0, 4).map((o: any) => (
                <div
                  key={o.id}
                  className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                >
                  <span className="font-semibold text-[#FFFFFF] truncate flex-1">{o.title}</span>
                  <div className="font-display shrink-0 text-[11px] flex items-center gap-2">
                    <span className="text-[#8A8A8A]">توقع {Number(o.predicted_z_log ?? 0).toFixed(2)}</span>
                    <span
                      className={`font-black ${
                        Number(o.actual_z_log_7d ?? 0) >= 0 ? "text-[#34D399]" : "text-[#FB7185]"
                      }`}
                    >
                      فعلي {Number(o.actual_z_log_7d ?? 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px] font-semibold text-[#8A8A8A]">
              بانتظار نشر أول توصية ومرور 7 أيام عليها لبدء قياس دقة التوقعات تلقائياً.
            </p>
          )}
        </Card>
      </div>

      {/* 3. فلتر حالات السجل */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {STATUS_TABS.map((t) => {
          const active = activeStatus === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onStatusChange(t.id)}
              className={`min-h-[36px] px-3.5 rounded-[999px] text-[12px] font-bold border shrink-0 transition-colors ${
                active
                  ? "bg-[#C4FF00] border-[#C4FF00] text-[#050505]"
                  : "bg-[#111111] border-[#262626] text-[#9A9A9A] hover:text-[#FFFFFF]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 4. قائمة التوصيات */}
      {recommendations.length === 0 ? (
        <EmptyState
          icon={<SearchCheck className="w-8 h-8" />}
          title="السجل فاضي هنا حالياً"
          description="ابحث عن أي موضوع في تبويب «الأفكار» واحفظ أفضل الخطط لتظهر هنا وتتابع نتائجها."
        />
      ) : (
        <div className="space-y-2.5">
          {recommendations.map((rec: any) => (
            <article key={rec.id} className="vanta-surface-card p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec.angle_tag && <Badge tone="neutral">{rec.angle_tag}</Badge>}
                    {rec.target_format && (
                      <Badge tone="sky">
                        {rec.target_format === "short" ? "شورتس" : "طويل"}
                      </Badge>
                    )}
                    {rec.status === "published" && <Badge tone="emerald">منشورة</Badge>}
                    {rec.status === "goal_created" && <Badge tone="volt">خطة فعّالة</Badge>}
                    {rec.status === "rejected" && (
                      <Badge tone="rose">
                        {REJECT_LABEL_MAP[rec.rejection_reason] || "متجاهَلة"}
                      </Badge>
                    )}
                  </div>
                  <h4 className="text-[14px] font-bold text-[#FFFFFF] leading-snug">
                    {rec.edited_title || rec.title_candidates_json?.[0]?.title || rec.topic_label}
                  </h4>
                </div>
                {rec.opportunity_score !== null && rec.opportunity_score !== undefined && (
                  <Badge tone="volt" className="font-display">
                    {rec.opportunity_score}/99
                  </Badge>
                )}
              </div>

              {activeStatus === "saved" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onConvertRec(rec.id)}
                    disabled={busyKey === `goal-${rec.id}`}
                    className="flex-1 min-h-[38px] rounded-[10px] bg-[#C4FF00] text-[#050505] text-[12px] font-black flex items-center justify-center gap-1.5"
                  >
                    <Target className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>{busyKey === `goal-${rec.id}` ? "جاري..." : "حوّل لخطة"}</span>
                  </button>

                  <select
                    aria-label="سبب التجاهل"
                    value={rejectReasonById[rec.id] || "not_my_style"}
                    onChange={(e) =>
                      setRejectReasonById((prev) => ({ ...prev, [rec.id]: e.target.value }))
                    }
                    className="min-h-[38px] bg-[#0B0B0B] border border-[#2A2A2A] rounded-[10px] px-2 text-[11px] font-semibold text-[#BDBDBD] outline-none"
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
                    className="min-h-[38px] px-3 rounded-[10px] bg-[#161616] border border-[#2E2E2E] text-[12px] font-bold text-[#9A9A9A] hover:text-[#FFFFFF]"
                  >
                    تجاهل
                  </button>
                </div>
              )}

              {rec.actual_z_log_7d !== null && rec.actual_z_log_7d !== undefined && (
                <div className="flex items-center justify-between text-[11px] font-semibold text-[#9A9A9A] pt-1 border-t border-[#222222]">
                  <span>النتيجة الموثقة بعد 7 أيام</span>
                  <bdi
                    className={`font-black font-display ${
                      Number(rec.actual_z_log_7d) >= 0 ? "text-[#34D399]" : "text-[#FB7185]"
                    }`}
                  >
                    Z={Number(rec.actual_z_log_7d).toFixed(2)}
                  </bdi>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
