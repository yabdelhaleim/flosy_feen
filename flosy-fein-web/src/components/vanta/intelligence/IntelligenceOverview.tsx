"use client";

import { useState } from "react";
import Link from "next/link";
import { formatNumber } from "@/lib/formatters";
import {
  Badge,
  BarRow,
  Card,
  MetricTile,
  ProgressBar,
  RingGauge,
  SectionHeader,
  Skeleton,
} from "@/components/ui";
import {
  Activity,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  Filter,
  Globe,
  Info,
  Layers,
  Link2,
  Lock,
  Megaphone,
  PlaySquare,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Unlock,
} from "lucide-react";

const PLATFORM_LABELS: Record<string, string> = {
  youtube: "يوتيوب",
  instagram: "إنستجرام",
  facebook: "فيسبوك",
  tiktok: "تيك توك",
};

const TIER_LABELS: Record<string, { label: string; tone: "neutral" | "sky" | "emerald" | "volt" }> = {
  nano: { label: "Nano", tone: "neutral" },
  micro: { label: "Micro", tone: "sky" },
  mid: { label: "Mid", tone: "emerald" },
  macro: { label: "Macro", tone: "volt" },
};

const GATE_META: {
  key: "best_time" | "topic" | "format" | "outcome";
  title: string;
  desc: string;
}[] = [
  { key: "best_time", title: "أفضل وقت نشر", desc: "مقارنة نوافذ اليوم والساعة" },
  { key: "topic", title: "المواضيع المتفوقة", desc: "أي مواضيع ترفع الأداء" },
  { key: "format", title: "الصيغة الأنجح", desc: "شورتس مقابل طويل بدقة" },
  { key: "outcome", title: "نطاق الأداء المتوقع", desc: "مدى Z-Log المتوقع بعد 7 أيام" },
];

export function IntelligenceOverview({
  loading,
  oauthStatus,
  crossPlatformProfile,
  brandFit,
  predictions,
  activeAds,
  syncingYouTube,
  onSyncYouTube,
}: {
  loading: boolean;
  oauthStatus: any;
  crossPlatformProfile: any;
  brandFit: any;
  predictions: any;
  activeAds: any;
  syncingYouTube: boolean;
  onSyncYouTube: (connectionId?: number) => void;
}) {
  const [showAllVerticals, setShowAllVerticals] = useState(false);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[164px] w-full" />
        <Skeleton className="h-[140px] w-full" />
        <Skeleton className="h-[190px] w-full" />
      </div>
    );
  }

  const activeYtConn = (oauthStatus?.connections || []).find(
    (c: any) => c.auth_mode === "oauth" && c.status === "active"
  );
  const ytSummary = oauthStatus?.analytics_summary;
  const buckets = crossPlatformProfile?.buckets || [];
  const transfers = crossPlatformProfile?.exploratory_topic_transfers || [];
  const funnel = predictions?.funnel_attribution;
  const gates = predictions?.gates || {};
  const verticals = brandFit?.verticals || [];
  const visibleVerticals = showAllVerticals ? verticals : verticals.slice(0, 4);
  const tierMeta = TIER_LABELS[String(brandFit?.commercial_tier || "").toLowerCase()] || {
    label: brandFit?.commercial_tier || "غير محدد",
    tone: "neutral" as const,
  };
  const adCampaigns = activeAds?.eligible_campaigns || [];

  return (
    <div className="space-y-4">
      {/* 1. بطاقة الهيرو: تحليلات يوتيوب الرسمية OAuth 2.0 */}
      <section className="vanta-hero-card p-4 space-y-3.5 animate-rise">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[11px] bg-[#FF2357]/15 border border-[#FF2357]/30 text-[#FF4D73] flex items-center justify-center shrink-0">
              <PlaySquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#FFFFFF] leading-tight">
                تحليلات يوتيوب الرسمية
              </h2>
              <p className="text-[11px] font-semibold text-[#9A9A9A] truncate mt-0.5">
                {activeYtConn
                  ? activeYtConn.account_name || activeYtConn.account_handle || activeYtConn.external_account_id
                  : "بيانات Impressions وCTR ومتوسط المشاهدة"}
              </p>
            </div>
          </div>

          {activeYtConn ? (
            <button
              type="button"
              onClick={() => onSyncYouTube(activeYtConn.id)}
              disabled={syncingYouTube}
              className="h-[34px] px-3 rounded-[10px] bg-[#1A1A1A] border border-[#2F2F2F] hover:border-[#C4FF00]/60 text-[11px] font-bold text-[#C4FF00] flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingYouTube ? "animate-spin" : ""}`} />
              <span>{syncingYouTube ? "جاري..." : "تحديث"}</span>
            </button>
          ) : (
            <Link
              href="/account"
              className="h-[34px] px-3 rounded-[10px] bg-[#C4FF00] text-[#050505] text-[11px] font-black flex items-center gap-1 shrink-0"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>اربط الآن</span>
            </Link>
          )}
        </div>

        {activeYtConn && ytSummary?.videos_count > 0 ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              <MetricTile
                label="الظهور"
                value={formatNumber(ytSummary.total_impressions || 0)}
                sublabel="Impressions"
              />
              <MetricTile
                label="نسبة النقر"
                value={ytSummary.avg_ctr !== null ? `${ytSummary.avg_ctr}%` : "—"}
                sublabel="متوسط CTR"
                accent
              />
              <MetricTile
                label="متوسط المشاهدة"
                value={ytSummary.avg_watch_sec !== null ? `${ytSummary.avg_watch_sec}ث` : "—"}
                sublabel="AVD"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold text-[#9A9A9A] pt-0.5">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
                <span>
                  موثق عبر OAuth · <bdi className="text-[#FFFFFF]">{ytSummary.videos_count}</bdi> فيديو
                </span>
              </span>
              <Link href="/account" className="text-[#C4FF00] hover:underline">
                إدارة الحسابات
              </Link>
            </div>
          </>
        ) : (
          <div className="rounded-[12px] bg-[#0B0B0B]/90 border border-[#242424] p-3 flex items-start justify-between gap-3">
            <p className="text-[12px] font-semibold text-[#BDBDBD] leading-relaxed">
              {activeYtConn
                ? "تم ربط قناتك بنجاح. اضغط «تحديث» لسحب أول دفعة من بيانات الظهور والـ CTR ومتوسط المشاهدة."
                : "اربط قناتك بصلاحية قراءة فقط (OAuth) لفتح تحليلات CTR والظهور ومعايرة دقة القمع وزيادة ثقة تقييم البراندات."}
            </p>
          </div>
        )}
      </section>

      {/* 2. معايرة القمع (Funnel Attribution — Phase 9) */}
      {predictions && funnel && (
        <Card className="space-y-3.5 animate-rise">
          <SectionHeader
            icon={<Filter className="w-4 h-4" />}
            title="تشخيص قمع المشاهدات"
            subtitle="يحدد فين بتضيع المشاهدات: العنوان ولا الموضوع ولا الاحتفاظ؟"
            action={
              funnel.bottleneck ? (
                <Badge tone="amber">{funnel.bottleneck}</Badge>
              ) : (
                <Badge tone={funnel.eligible ? "emerald" : "neutral"}>
                  {funnel.eligible ? "مُفعّل" : `عينة ${funnel.sample_size || 0}`}
                </Badge>
              )
            }
          />

          {funnel.diagnosis && (
            <div className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] px-3 py-2.5 text-[12px] font-semibold text-[#E5E5E5] leading-relaxed">
              {funnel.diagnosis}
            </div>
          )}

          {funnel.eligible && (
            <>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] py-2 px-1">
                  <span className="text-[11px] font-semibold text-[#9A9A9A] block">ظهور</span>
                  <bdi className="text-[13px] font-black font-display text-[#FFFFFF]">
                    {formatNumber(funnel.avg_impressions || 0)}
                  </bdi>
                </div>
                <div className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] py-2 px-1">
                  <span className="text-[11px] font-semibold text-[#9A9A9A] block">CTR</span>
                  <bdi className="text-[13px] font-black font-display text-[#C4FF00]">
                    {funnel.avg_ctr !== null ? `${funnel.avg_ctr}%` : "—"}
                  </bdi>
                </div>
                <div className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] py-2 px-1">
                  <span className="text-[11px] font-semibold text-[#9A9A9A] block">بقاء</span>
                  <bdi className="text-[13px] font-black font-display text-[#34D399]">
                    {funnel.avg_watch_sec !== null ? `${funnel.avg_watch_sec}ث` : "—"}
                  </bdi>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <BarRow
                  label="أثر العنوان والصورة المصغّرة (Hook/CTR)"
                  value={Number(funnel.title_hook_weight || 0) * 100}
                  color="#C4FF00"
                />
                <BarRow
                  label="أثر اختيار الموضوع (Topic)"
                  value={Number(funnel.topic_weight || 0) * 100}
                  color="#38BDF8"
                />
                <BarRow
                  label="أثر جودة الاحتفاظ (Retention/AVD)"
                  value={Number(funnel.retention_weight || 0) * 100}
                  color="#00BB7F"
                />
              </div>
            </>
          )}
        </Card>
      )}

      {/* 3. التنبؤات المحكومة بالأدلة (4 بوابات مستقلة — Phase 9) */}
      {predictions && (
        <Card className="space-y-3.5 animate-rise">
          <SectionHeader
            icon={<Clock className="w-4 h-4" />}
            title="توقعات مبنية على الأدلة"
            subtitle="كل توقع يفتح فقط لما يتوفر عدد كافٍ من بياناتك الفعلية"
          />

          <div className="grid grid-cols-1 gap-2.5">
            {GATE_META.map(({ key, title, desc }) => {
              const gate = gates[key];
              const block =
                key === "best_time"
                  ? predictions.best_time
                  : key === "topic"
                    ? predictions.topic_prediction
                    : key === "format"
                      ? predictions.format_prediction
                      : predictions.outcome_interval;
              const isActive = block?.status === "active";
              const pct = Number(gate?.progress_pct ?? (isActive ? 100 : 0));

              return (
                <div
                  key={key}
                  className={`rounded-[12px] p-3 border space-y-2 ${
                    isActive
                      ? "bg-[#C4FF00]/[0.05] border-[#C4FF00]/35"
                      : "bg-[#0B0B0B] border-[#242424]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isActive ? (
                        <Unlock className="w-3.5 h-3.5 text-[#C4FF00] shrink-0" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-[#777777] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <h4 className="text-[13px] font-bold text-[#FFFFFF] leading-tight">{title}</h4>
                        <p className="text-[11px] font-semibold text-[#8A8A8A] leading-tight mt-0.5">
                          {desc}
                        </p>
                      </div>
                    </div>
                    <Badge tone={isActive ? "volt" : "neutral"}>
                      {isActive ? "مُفعّل" : `${Math.round(pct)}%`}
                    </Badge>
                  </div>

                  {isActive ? (
                    <div className="text-[12px] text-[#EDEDED] space-y-1.5 pt-0.5">
                      {key === "best_time" && block?.best_window && (
                        <p className="font-bold text-[#C4FF00]">
                          {block.best_window.day_ar} — {block.best_window.block_ar}
                          {block.best_window.lift_log !== undefined && (
                            <span className="text-[#9A9A9A] font-semibold mr-2">
                              (أثر +{Number(block.best_window.lift_log).toFixed(2)})
                            </span>
                          )}
                        </p>
                      )}
                      {key === "topic" && block?.top_topics?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {block.top_topics.slice(0, 4).map((t: any, idx: number) => (
                            <Badge key={idx} tone="sky">
                              {t.topic} (+{Number(t.lift_log || 0).toFixed(2)})
                            </Badge>
                          ))}
                        </div>
                      )}
                      {key === "format" && block?.best_format && (
                        <p className="font-bold text-[#34D399]">
                          الأقوى لقناتك:{" "}
                          {block.best_format === "short" ? "شورتس" : "فيديو طويل"}
                        </p>
                      )}
                      {key === "outcome" && (
                        <p className="font-display font-bold text-[#FFFFFF]">
                          المدى المعتاد (P25–P75):{" "}
                          <bdi className="text-[#C4FF00]">
                            {Number(block.p25_z_log ?? 0).toFixed(2)} إلى{" "}
                            {Number(block.p75_z_log ?? 0).toFixed(2)}
                          </bdi>
                        </p>
                      )}
                      {block?.mae_score !== undefined && block?.baseline_mae !== undefined && (
                        <p className="text-[11px] font-semibold text-[#9A9A9A] font-display">
                          دقة الاختبار (MAE): {Number(block.mae_score).toFixed(2)} مقابل الأساس{" "}
                          {Number(block.baseline_mae).toFixed(2)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <ProgressBar percent={pct} color={pct >= 70 ? "#C4FF00" : "#555555"} />
                      <p className="text-[11px] font-semibold text-[#9A9A9A]">
                        {gate?.progress_label || block?.progress_label || "جاري جمع البيانات الكافية"}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* 4. مقارنة الأداء عبر المنصات (Z_bucket — Phase 7) */}
      <Card className="space-y-3.5 animate-rise">
        <SectionHeader
          icon={<Globe className="w-4 h-4" />}
          title="الأداء عبر المنصات (Z_bucket)"
          subtitle="نُقارن كل منصة وصيغة بمعيارها الداخلي دون خلط المشاهدات الخام"
          action={<Badge tone="neutral">{buckets.length} شريحة</Badge>}
        />

        {buckets.length > 0 ? (
          <div className="space-y-2.5">
            {buckets.map((b: any) => (
              <div
                key={b.bucket}
                className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[13px] font-bold text-[#FFFFFF]">
                      {PLATFORM_LABELS[b.platform] || b.platform} · {b.format}
                    </span>
                    {b.confidence && (
                      <Badge
                        tone={
                          b.confidence === "high"
                            ? "emerald"
                            : b.confidence === "medium"
                              ? "sky"
                              : "neutral"
                        }
                      >
                        {b.confidence === "high"
                          ? "ثقة عالية"
                          : b.confidence === "medium"
                            ? "ثقة متوسطة"
                            : "عينة صغيرة"}
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-[#8A8A8A]">
                    {b.metric_semantics} · <bdi>{b.sample_size}</bdi> منشور
                  </p>
                </div>

                <div className="text-left shrink-0 font-display">
                  <bdi className="text-[14px] font-black text-[#FFFFFF] block">
                    {formatNumber(b.median_views)}
                  </bdi>
                  <span className="text-[11px] font-bold text-[#C4FF00]">
                    أعلى Z={b.top_z_bucket}
                  </span>
                </div>
              </div>
            ))}

            {transfers.length > 0 && (
              <div className="pt-1 space-y-2">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#7DD3FC]">
                  <Layers className="w-3.5 h-3.5" />
                  <span>أفكار ناجحة قابلة للنقل بين المنصات (استكشافية)</span>
                </div>
                {transfers.slice(0, 3).map((tr: any, idx: number) => (
                  <div
                    key={idx}
                    className="rounded-[10px] bg-[#38BDF8]/[0.06] border border-[#38BDF8]/25 px-3 py-2 space-y-1"
                  >
                    <p className="text-[12px] font-bold text-[#FFFFFF]">{tr.topic}</p>
                    <p className="text-[11px] font-semibold text-[#9A9A9A]">
                      {tr.note || `ظهرت في: ${(tr.platforms || []).join("، ")}`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3 flex items-center justify-between gap-3">
            <p className="text-[12px] font-semibold text-[#9A9A9A] leading-relaxed">
              اربط إنستجرام أو فيسبوك من صفحة «حسابي» لرؤية مقارنة موحّدة بين كل منصة.
            </p>
            <Link
              href="/account"
              className="text-[12px] font-bold text-[#C4FF00] whitespace-nowrap shrink-0 hover:underline"
            >
              ربط منصة
            </Link>
          </div>
        )}
      </Card>

      {/* 5. الجاهزية التجارية والبراندات (Brand Fit — Phase 8) */}
      {brandFit && (
        <Card className="space-y-3.5 animate-rise">
          <SectionHeader
            icon={<Briefcase className="w-4 h-4" />}
            title="الجاهزية للبراندات والرعايات"
            subtitle="تقييم إحصائي مبني على المشاهدات المستقرة (P25) وليس عرضاً فعلياً"
            action={<Badge tone={tierMeta.tone}>{tierMeta.label}</Badge>}
          />

          <div className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3 flex items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <span className="text-[11px] font-semibold text-[#9A9A9A] block">
                المشاهدات المستقرة (P25)
              </span>
              <bdi className="text-[20px] font-black font-display text-[#FFFFFF] block leading-none">
                {formatNumber(brandFit.p25_stable_views || 0)}
              </bdi>
              <span className="text-[11px] font-semibold text-[#8A8A8A] block">
                {brandFit.has_oauth_demographics
                  ? "موثّقة ببيانات الجمهور الرسمية"
                  : "سقف الثقة 55% لحين ربط OAuth"}
              </span>
            </div>

            <RingGauge
              value={Number(brandFit.confidence_score || 0)}
              max={100}
              size={64}
              strokeWidth={6}
              color={brandFit.has_oauth_demographics ? "#00BB7F" : "#F99C00"}
              label={`${Math.round(Number(brandFit.confidence_score || 0))}%`}
              sublabel="ثقة"
            />
          </div>

          {verticals.length > 0 && (
            <div className="space-y-2.5">
              {visibleVerticals.map((v: any) => (
                <BarRow
                  key={v.vertical_slug}
                  label={v.name_ar || v.name_en}
                  value={Number(v.fit_score || 0)}
                  max={99}
                  displayValue={`${v.fit_score}/99`}
                  color={Number(v.fit_score) >= 70 ? "#C4FF00" : Number(v.fit_score) >= 45 ? "#00BB7F" : "#7A7A7A"}
                />
              ))}
              {verticals.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllVerticals((prev) => !prev)}
                  className="w-full py-2 text-[12px] font-bold text-[#C4FF00] flex items-center justify-center gap-1"
                >
                  <span>{showAllVerticals ? "عرض أقل" : `عرض كل المجالات (${verticals.length})`}</span>
                  {showAllVerticals ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>
          )}

          {brandFit.disclaimer && (
            <div className="flex items-start gap-2 rounded-[10px] bg-[#191919] border border-[#2A2A2A] px-3 py-2 text-[11px] font-semibold text-[#9A9A9A] leading-relaxed">
              <Info className="w-3.5 h-3.5 text-[#FBBF24] shrink-0 mt-0.5" />
              <span>{brandFit.disclaimer}</span>
            </div>
          )}
        </Card>
      )}

      {/* 6. الفرص الإعلانية النشطة الموثقة (Phase 10) */}
      {adCampaigns.length > 0 && (
        <section className="vanta-hero-card p-4 space-y-3 animate-rise">
          <SectionHeader
            icon={<Megaphone className="w-4 h-4" />}
            title="حملات إعلانية نشطة مؤهل لها"
            subtitle="فرص موثقة تطابق حد مشاهداتك المستقرة"
            action={<Badge tone="volt">{adCampaigns.length} متاح</Badge>}
          />
          <div className="space-y-2">
            {adCampaigns.map((camp: any) => (
              <div
                key={camp.id}
                className="rounded-[12px] bg-[#0B0B0B] border border-[#2A2A2A] p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-[#FFFFFF]">
                    {camp.brand_name} — {camp.campaign_title}
                  </span>
                  <Badge tone="volt">{camp.payout_display}</Badge>
                </div>
                <p className="text-[11px] font-semibold text-[#9A9A9A]">
                  الحد الأدنى المستقر:{" "}
                  <bdi className="text-[#FFFFFF]">{formatNumber(camp.min_p25_views)}</bdi> مشاهدة ·{" "}
                  {camp.source_provider}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ملاحظة منهجية واضحة */}
      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#7A7A7A] py-1">
        <Activity className="w-3.5 h-3.5 text-[#C4FF00]" />
        <span>محرك VANTA إحصائي حتمي — يبني القرارات من أرقامك فقط بدون تخمين</span>
        <TrendingUp className="w-3.5 h-3.5 text-[#00BB7F]" />
      </div>
    </div>
  );
}
