"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDateArabic, formatNumber } from "@/lib/formatters";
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
  ExternalLink,
  Eye,
  Filter,
  Globe,
  Heart,
  Info,
  Layers,
  Link2,
  Lock,
  Megaphone,
  MessageCircle,
  PlaySquare,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Unlock,
} from "lucide-react";

export type IntelPlatform = "all" | "youtube" | "facebook" | "instagram" | "tiktok";

const PLATFORM_LABELS: Record<string, string> = {
  all: "كل المنصات",
  youtube: "يوتيوب",
  facebook: "فيسبوك",
  instagram: "إنستجرام",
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
  { key: "format", title: "الصيغة الأنجح", desc: "المقارنة بين الصيغ بدقة" },
  { key: "outcome", title: "نطاق الأداء المتوقع", desc: "مدى Z-Log المتوقع بعد 7 أيام" },
];

export function IntelligenceOverview({
  loading,
  selectedPlatform,
  onSelectPlatform,
  oauthStatus,
  mpStatus,
  brandFit,
  predictions,
  activeAds,
  syncingPlatform,
  onSyncPlatform,
}: {
  loading: boolean;
  selectedPlatform: IntelPlatform;
  onSelectPlatform: (plat: IntelPlatform) => void;
  oauthStatus: any;
  mpStatus: any;
  brandFit: any;
  predictions: any;
  activeAds: any;
  syncingPlatform: string | null;
  onSyncPlatform: (platform: "youtube" | "instagram" | "facebook" | "tiktok", connId?: number) => void;
}) {
  const [showAllVerticals, setShowAllVerticals] = useState(false);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[44px] w-full" />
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
  const ytContentSummary = oauthStatus?.content_summary;

  const mpConns = mpStatus?.connections || [];
  const mpFlags = mpStatus?.flags || {};
  const mpSummaries = mpStatus?.platform_summaries || {};
  const crossPlatformProfile = mpStatus?.profile;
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

  const platformChoices: IntelPlatform[] = [
    "all",
    "youtube",
    "facebook",
    "instagram",
    ...(mpFlags?.tiktok ? (["tiktok"] as IntelPlatform[]) : []),
  ];

  const socialPlatformsToShow: ("facebook" | "instagram" | "tiktok")[] =
    selectedPlatform === "all"
      ? (["facebook", "instagram", ...(mpFlags?.tiktok ? ["tiktok"] : [])] as (
          | "facebook"
          | "instagram"
          | "tiktok"
        )[])
      : selectedPlatform === "facebook" || selectedPlatform === "instagram" || selectedPlatform === "tiktok"
        ? [selectedPlatform]
        : [];

  const activeConnectedPlatforms = [
    activeYtConn ? "youtube" : null,
    ...mpConns.filter((c: any) => c.status === "active").map((c: any) => c.platform),
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      {/* شريط إرشادي مختصر + مبدل المنصة */}
      <div className="rounded-[12px] bg-[#101010] border border-[#242424] px-3.5 py-2.5 flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold text-[#BDBDBD] leading-relaxed">
          اختر المنصة لمراجعة أرقامها وتحديث بياناتها، أو اعرض مقارنة الكل.
        </p>
        <Badge tone={activeConnectedPlatforms.length > 0 ? "emerald" : "neutral"}>
          {activeConnectedPlatforms.length} مربوطة
        </Badge>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {platformChoices.map((plat) => {
          const active = selectedPlatform === plat;
          const isConnected =
            plat === "all"
              ? activeConnectedPlatforms.length > 0
              : plat === "youtube"
                ? Boolean(activeYtConn)
                : mpConns.some((c: any) => c.platform === plat && c.status === "active");

          return (
            <button
              key={plat}
              type="button"
              onClick={() => onSelectPlatform(plat)}
              className={`min-h-[36px] px-3 rounded-[999px] text-[12px] font-bold border shrink-0 flex items-center gap-1.5 transition-colors ${
                active
                  ? "bg-[#C4FF00] border-[#C4FF00] text-[#050505]"
                  : "bg-[#111111] border-[#262626] text-[#9A9A9A] hover:text-[#FFFFFF]"
              }`}
            >
              <span>{PLATFORM_LABELS[plat]}</span>
              {plat !== "all" && isConnected && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? "bg-[#050505]" : "bg-[#00BB7F]"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 1. بطاقة يوتيوب الرسمية OAuth 2.0 */}
      {(selectedPlatform === "all" || selectedPlatform === "youtube") && (
        <section className="vanta-hero-card p-4 space-y-3.5 animate-rise">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[11px] bg-[#FF2357]/15 border border-[#FF2357]/30 text-[#FF4D73] flex items-center justify-center shrink-0">
                <PlaySquare className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-[#FFFFFF] leading-tight">يوتيوب (OAuth)</h2>
                <p className="text-[11px] font-semibold text-[#9A9A9A] truncate mt-0.5">
                  {activeYtConn
                    ? activeYtConn.account_name ||
                      activeYtConn.account_handle ||
                      activeYtConn.external_account_id
                    : "Impressions · CTR · متوسط وقت المشاهدة"}
                </p>
              </div>
            </div>

            {activeYtConn ? (
              <button
                type="button"
                onClick={() => onSyncPlatform("youtube", activeYtConn.id)}
                disabled={syncingPlatform === "youtube"}
                className="h-[34px] px-3 rounded-[10px] bg-[#1A1A1A] border border-[#2F2F2F] hover:border-[#C4FF00]/60 text-[11px] font-bold text-[#C4FF00] flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingPlatform === "youtube" ? "animate-spin" : ""}`}
                />
                <span>{syncingPlatform === "youtube" ? "جاري..." : "تحديث"}</span>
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
                  sublabel="CTR"
                  accent
                />
                <MetricTile
                  label="متوسط المشاهدة"
                  value={ytSummary.avg_watch_sec !== null ? `${ytSummary.avg_watch_sec}ث` : "—"}
                  sublabel="AVD"
                />
              </div>

              {ytContentSummary?.recent_items?.length > 0 && selectedPlatform === "youtube" && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] font-bold text-[#9A9A9A] block">
                    أحدث الفيديوهات المسحوبة ({ytContentSummary.items_count})
                  </span>
                  {ytContentSummary.recent_items.slice(0, 3).map((item: any) => (
                    <a
                      key={item.id}
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] hover:border-[#C4FF00]/50 px-3 py-2 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="font-semibold text-[#FFFFFF] truncate flex-1">{item.title}</span>
                      <span className="font-display text-[11px] font-bold text-[#C4FF00] shrink-0 flex items-center gap-1">
                        <Eye className="w-3 h-3" />
                        <bdi>{item.views !== null ? formatNumber(item.views) : "—"}</bdi>
                      </span>
                    </a>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] font-semibold text-[#9A9A9A] pt-0.5">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>
                    موثق · <bdi className="text-[#FFFFFF]">{ytSummary.videos_count}</bdi> فيديو
                  </span>
                </span>
                <Link href="/account" className="text-[#C4FF00] hover:underline">
                  إدارة الربط
                </Link>
              </div>
            </>
          ) : (
            <div className="rounded-[12px] bg-[#0B0B0B]/90 border border-[#242424] p-3">
              <p className="text-[12px] font-semibold text-[#BDBDBD] leading-relaxed">
                {activeYtConn
                  ? "قناتك مربوطة بنجاح. اضغط «تحديث» لسحب أول دفعة من بيانات الظهور والـ CTR ومتوسط المشاهدة."
                  : "اربط قناتك من «حسابي» لفتح تحليلات CTR والظهور ومعايرة القمع بدقة."}
              </p>
            </div>
          )}
        </section>
      )}

      {/* 2. بطاقات تحليلات باقي المنصات (فيسبوك · إنستجرام · تيك توك) */}
      {socialPlatformsToShow.map((plat) => {
        const activeConn = mpConns.find((c: any) => c.platform === plat && c.status === "active");
        const enabled = Boolean(mpFlags?.[plat]);
        const sum = mpSummaries?.[plat];
        const hasItems = (sum?.items_count || 0) > 0;

        // في وضع "الكل": لو المنصة غير مفعّلة ومش مربوطة ومفيش لها بيانات نخفيها لتقليل الزحمة
        if (selectedPlatform === "all" && !activeConn && !hasItems) {
          return null;
        }

        const isSyncing = syncingPlatform === plat;

        return (
          <Card key={plat} className="space-y-3 animate-rise">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-[11px] bg-[#38BDF8]/12 border border-[#38BDF8]/30 text-[#7DD3FC] flex items-center justify-center shrink-0">
                  <Globe className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-[15px] font-bold text-[#FFFFFF]">{PLATFORM_LABELS[plat]}</h2>
                    {activeConn ? (
                      <Badge tone="emerald">متصل</Badge>
                    ) : enabled ? (
                      <Badge tone="neutral">غير مربوط</Badge>
                    ) : (
                      <Badge tone="neutral">معطّل</Badge>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-[#9A9A9A] truncate mt-0.5">
                    {activeConn
                      ? activeConn.account_name || activeConn.account_handle || activeConn.external_account_id
                      : "صفحات أو حسابات منشئ المحتوى"}
                    {activeConn?.last_synced_at
                      ? ` · آخر تحديث ${formatDateArabic(activeConn.last_synced_at)}`
                      : ""}
                  </p>
                </div>
              </div>

              {activeConn ? (
                <button
                  type="button"
                  onClick={() => onSyncPlatform(plat, activeConn.id)}
                  disabled={isSyncing}
                  className="h-[34px] px-3 rounded-[10px] bg-[#1A1A1A] border border-[#2F2F2F] hover:border-[#C4FF00]/60 text-[11px] font-bold text-[#C4FF00] flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                  <span>{isSyncing ? "جاري..." : "تحديث"}</span>
                </button>
              ) : (
                <Link
                  href="/account"
                  className="h-[34px] px-3 rounded-[10px] bg-[#1A1A1A] border border-[#2F2F2F] text-[11px] font-bold text-[#C4FF00] flex items-center gap-1 shrink-0"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>من حسابي</span>
                </Link>
              )}
            </div>

            {hasItems ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <MetricTile label="المنشورات" value={formatNumber(sum.items_count)} />
                  <MetricTile label="المشاهدات" value={formatNumber(sum.total_views)} accent />
                  <MetricTile label="الإعجابات" value={formatNumber(sum.total_likes)} />
                  <MetricTile label="التعليقات" value={formatNumber(sum.total_comments)} />
                </div>

                {sum.recent_items?.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#9A9A9A] block">
                      أحدث المنشورات المسحوبة
                    </span>
                    {sum.recent_items.slice(0, selectedPlatform === "all" ? 2 : 5).map((item: any) => (
                      <a
                        key={item.id}
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] hover:border-[#C4FF00]/50 px-3 py-2 flex items-center justify-between gap-2 text-[12px] transition-colors"
                      >
                        <span className="font-semibold text-[#FFFFFF] truncate flex-1">
                          {item.title}
                        </span>
                        <div className="flex items-center gap-2.5 text-[11px] font-display text-[#9A9A9A] shrink-0">
                          {item.views !== null && (
                            <span className="flex items-center gap-1 text-[#C4FF00] font-bold">
                              <Eye className="w-3 h-3" />
                              <bdi>{formatNumber(item.views)}</bdi>
                            </span>
                          )}
                          {item.likes !== null && (
                            <span className="flex items-center gap-1">
                              <Heart className="w-3 h-3 text-[#FB7185]" />
                              <bdi>{formatNumber(item.likes)}</bdi>
                            </span>
                          )}
                          {item.comments !== null && (
                            <span className="flex items-center gap-1">
                              <MessageCircle className="w-3 h-3 text-[#7DD3FC]" />
                              <bdi>{formatNumber(item.comments)}</bdi>
                            </span>
                          )}
                          <ExternalLink className="w-3 h-3 text-[#666666]" />
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3">
                <p className="text-[12px] font-semibold text-[#BDBDBD] leading-relaxed">
                  {activeConn
                    ? `حساب ${PLATFORM_LABELS[plat]} مربوط. اضغط «تحديث» أعلى البطاقة لسحب أحدث المنشورات والمشاهدات والتفاعلات الآن.`
                    : `اربط حساب ${PLATFORM_LABELS[plat]} من صفحة «حسابي» لبدء تحليل المنشورات ومقارنة الأداء.`}
                </p>
              </div>
            )}
          </Card>
        );
      })}

      {/* 3. تشخيص القمع والتوقعات للمنصة المختارة */}
      {predictions && funnel && (
        <Card className="space-y-3.5 animate-rise">
          <SectionHeader
            icon={<Filter className="w-4 h-4" />}
            title={`تشخيص قمع المشاهدات (${
              PLATFORM_LABELS[selectedPlatform === "all" ? "youtube" : selectedPlatform]
            })`}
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

      {/* 4. التنبؤات المحكومة بالأدلة */}
      {predictions && (
        <Card className="space-y-3.5 animate-rise">
          <SectionHeader
            icon={<Clock className="w-4 h-4" />}
            title="توقعات مبنية على الأدلة"
            subtitle="كل توقع يفتح فقط لما يتوفر عدد كافٍ من منشورات المنصة"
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
                          الأقوى لحسابك: {block.best_format === "short" ? "شورتس / ريلز" : block.best_format}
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

      {/* 5. مقارنة الأداء المعياري عبر المنصات (Z_bucket) */}
      {buckets.length > 0 && (
        <Card className="space-y-3.5 animate-rise">
          <SectionHeader
            icon={<Layers className="w-4 h-4" />}
            title="المقارنة المعيارية (Z_bucket)"
            subtitle="تقييم كل منصة وصيغة بمعيارها الداخلي دون خلط المشاهدات الخام"
            action={<Badge tone="neutral">{buckets.length} شريحة</Badge>}
          />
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
                  <span className="text-[11px] font-bold text-[#C4FF00]">أعلى Z={b.top_z_bucket}</span>
                </div>
              </div>
            ))}

            {transfers.length > 0 && (
              <div className="pt-1 space-y-2">
                <span className="text-[12px] font-bold text-[#7DD3FC] block">
                  مواضيع متفوقة عبر أكثر من منصة (استكشافية)
                </span>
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
        </Card>
      )}

      {/* 6. الجاهزية التجارية والبراندات */}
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
                  color={
                    Number(v.fit_score) >= 70
                      ? "#C4FF00"
                      : Number(v.fit_score) >= 45
                        ? "#00BB7F"
                        : "#7A7A7A"
                  }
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

      {/* 7. الفرص الإعلانية النشطة */}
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

      <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#7A7A7A] py-1">
        <Activity className="w-3.5 h-3.5 text-[#C4FF00]" />
        <span>محرك VANTA إحصائي حتمي — يبني القرارات من أرقامك فقط بدون تخمين</span>
        <TrendingUp className="w-3.5 h-3.5 text-[#00BB7F]" />
      </div>
    </div>
  );
}
