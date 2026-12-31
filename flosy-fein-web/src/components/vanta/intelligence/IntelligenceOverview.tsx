"use client";

import { useState } from "react";
import Link from "next/link";
import { formatDateArabic, formatNumber } from "@/lib/formatters";
import { extractQuickTopic } from "@/lib/taskLinks";
import { Badge, BarRow, ProgressBar, RingGauge, Skeleton } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { PlatformAlgorithmCard } from "@/components/vanta/intelligence/PlatformAlgorithmCard";
import {
  Briefcase,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  Heart,
  Link2,
  Lock,
  Megaphone,
  MessageCircle,
  PlaySquare,
  RefreshCw,
  Unlock,
} from "lucide-react";

export type IntelPlatform = "all" | "youtube" | "facebook" | "instagram" | "tiktok";

const PLATFORM_LABELS: Record<string, string> = {
  all: "الكل",
  youtube: "يوتيوب",
  facebook: "فيسبوك",
  instagram: "إنستجرام",
  tiktok: "تيك توك",
};

const TIER_LABELS: Record<string, { label: string; tone: "neutral" | "emerald" | "volt" }> = {
  nano: { label: "بداية", tone: "neutral" },
  micro: { label: "صاعد", tone: "neutral" },
  mid: { label: "متوسط", tone: "emerald" },
  macro: { label: "كبير", tone: "volt" },
};

const GATE_META: {
  key: "best_time" | "topic" | "format" | "outcome";
  title: string;
  desc: string;
}[] = [
  { key: "best_time", title: "أفضل وقت للنشر", desc: "أكثر يوم وساعة بيجيبوا مشاهدات" },
  { key: "topic", title: "المواضيع الأنجح", desc: "أكثر مواضيع بتعجب جمهورك" },
  { key: "format", title: "الشكل الأنجح", desc: "قصير ولا طويل لقناتك" },
  { key: "outcome", title: "المستوى المتوقع", desc: "المتوسط الطبيعي بعد 7 أيام" },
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
  const [advancedOpen, setAdvancedOpen] = useState(false);

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[44px] rounded-full" />
        <Skeleton className="h-[148px] rounded-[22px]" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[112px] rounded-[22px]" />
          <Skeleton className="h-[112px] rounded-[22px]" />
        </div>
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
  const tierMeta = TIER_LABELS[String(brandFit?.commercial_tier || "").toLowerCase()] || {
    label: "قيد التقييم",
    tone: "neutral" as const,
  };
  const adCampaigns = activeAds?.eligible_campaigns || [];

  // نعرض المنصات المفعّلة فقط (ممنوع إظهار منصات معطلة أو "قريباً")
  const enabledSocials = (["facebook", "instagram", "tiktok"] as const).filter(
    (plat) => Boolean(mpFlags?.[plat]) || mpConns.some((c: any) => c.platform === plat && c.status === "active")
  );

  const platformChoices: IntelPlatform[] = ["all", "youtube", ...enabledSocials];

  const socialPlatformsToShow =
    selectedPlatform === "all"
      ? enabledSocials
      : enabledSocials.includes(selectedPlatform as any)
        ? [selectedPlatform as "facebook" | "instagram" | "tiktok"]
        : [];

  const totalConnected =
    (activeYtConn ? 1 : 0) +
    mpConns.filter((c: any) => c.status === "active" && mpFlags?.[c.platform] !== false).length;

  return (
    <div className="space-y-3.5">
      {/* مبدّل المنصات المدمج */}
      {platformChoices.length > 2 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {platformChoices.map((plat) => {
            const active = selectedPlatform === plat;
            const isConnected =
              plat === "all"
                ? totalConnected > 0
                : plat === "youtube"
                  ? Boolean(activeYtConn)
                  : mpConns.some((c: any) => c.platform === plat && c.status === "active");

            return (
              <button
                key={plat}
                type="button"
                onClick={() => onSelectPlatform(plat)}
                className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold shrink-0 flex items-center gap-2 transition-colors ${
                  active
                    ? "bg-[#C4FF00] text-[#050505]"
                    : "bg-[#141414] text-[#9A9A9A] hover:text-[#FFFFFF]"
                }`}
              >
                <span>{PLATFORM_LABELS[plat]}</span>
                {plat !== "all" && isConnected && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      active ? "bg-[#050505]" : "bg-[#00BB7F] vanta-pulse-dot"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* حالة عدم ربط أي قناة: زرار الربط في نفس مكان النتائج */}
      {totalConnected === 0 && (
        <section className="vanta-bento-tile bg-[#141414] animate-rise">
          <div className="bg-[#C4FF00] text-[#050505] px-4 pt-4 pb-3 space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#050505]/75">ابدأ بربط حسابك</span>
              <span className="w-2 h-2 rounded-full bg-[#050505] vanta-pulse-dot" />
            </div>
            <h2 className="text-[19px] font-bold leading-snug">
              اربط قناتك عشان تظهر أرقامك هنا
            </h2>
          </div>
          <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={20} parallax />
          <div className="bg-[#141414] px-4 pt-1 pb-4 space-y-3">
            <p className="text-[14px] text-[#9A9A9A] leading-relaxed">
              الربط للقراءة فقط وآمن — بنعرضلك المشاهدات، نسبة النقر، متوسط المشاهدة، وأنجح الفيديوهات.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/account#connect"
                className="min-h-[46px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[14px] font-bold flex items-center justify-center gap-1.5"
              >
                <Link2 className="w-4 h-4" />
                <span>اربط قناة</span>
              </Link>
              <Link
                href="/account#api-key"
                className="min-h-[46px] px-4 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[13px] font-semibold flex items-center justify-center"
              >
                مفتاح يوتيوب
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 1. بطاقة يوتيوب (مقسومة بموجة متحركة) */}
      {(selectedPlatform === "all" || selectedPlatform === "youtube") &&
        (activeYtConn || selectedPlatform === "youtube") && (
          <section className="vanta-bento-tile bg-[#141414] animate-rise">
            <div className="bg-[#1D1D1D] px-4 pt-4 pb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-[12px] bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
                  <PlaySquare className="w-5 h-5 stroke-[2.2]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[16px] font-bold text-[#FFFFFF] truncate">يوتيوب</h2>
                  <p className="text-[12px] font-medium text-[#9A9A9A] truncate">
                    {activeYtConn
                      ? activeYtConn.account_name ||
                        activeYtConn.account_handle ||
                        activeYtConn.external_account_id
                      : "مش مربوط لسه"}
                  </p>
                </div>
              </div>

              {activeYtConn ? (
                <button
                  type="button"
                  onClick={() => onSyncPlatform("youtube", activeYtConn.id)}
                  disabled={syncingPlatform === "youtube"}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#141414] text-[12px] font-bold text-[#C4FF00] flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${syncingPlatform === "youtube" ? "animate-spin" : ""}`}
                  />
                  <span>{syncingPlatform === "youtube" ? "جاري..." : "تحديث"}</span>
                </button>
              ) : (
                <Link
                  href="/account#connect"
                  className="min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Link2 className="w-4 h-4" />
                  <span>ربط</span>
                </Link>
              )}
            </div>

            <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={16} parallax />

            <div className="bg-[#141414] px-4 pb-4 pt-1 space-y-3">
              {activeYtConn && ytSummary?.videos_count > 0 ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <bdi className="block text-[20px] font-bold font-display text-[#FFFFFF]">
                        {formatNumber(ytSummary.total_impressions || 0)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">مرات الظهور</span>
                    </div>
                    <div className="border-x border-[#2A2A2A]/70">
                      <bdi className="block text-[20px] font-bold font-display text-[#C4FF00]">
                        {ytSummary.avg_ctr !== null ? `${ytSummary.avg_ctr}%` : "—"}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">نسبة النقر</span>
                    </div>
                    <div>
                      <bdi className="block text-[20px] font-bold font-display text-[#FFFFFF]">
                        {ytSummary.avg_watch_sec !== null ? `${ytSummary.avg_watch_sec}ث` : "—"}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">متوسط المشاهدة</span>
                    </div>
                  </div>

                  {ytContentSummary?.recent_items?.length > 0 && (() => {
                    const ytWithViews = ytContentSummary.recent_items.filter(
                      (i: any) => i.views !== null && i.views !== undefined
                    );
                    const sorted = [...ytWithViews].sort(
                      (a: any, b: any) => Number(b.views) - Number(a.views)
                    );
                    const topVideo = sorted[0];
                    const weakVideo = sorted.length >= 2 ? sorted[sorted.length - 1] : null;
                    return (
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#2A2A2A]/60">
                        {topVideo && (
                          <Link
                            href={`/channel?tab=ideas&q=${encodeURIComponent(extractQuickTopic(topVideo.title))}`}
                            className="min-h-[44px] px-3 rounded-full bg-[#C4FF00] text-[#050505] text-[12px] font-bold flex items-center justify-center text-center"
                          >
                            اعمل فيديو زي الأنجح
                          </Link>
                        )}
                        {weakVideo && (
                          <Link
                            href={`/channel?tab=checker&mode=title&title=${encodeURIComponent(weakVideo.title)}`}
                            className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[12px] font-bold flex items-center justify-center text-center"
                          >
                            حسّن عنوان الأضعف
                          </Link>
                        )}
                      </div>
                    );
                  })()}

                  {ytContentSummary?.recent_items?.length > 0 && selectedPlatform === "youtube" && (
                    <div className="space-y-2 pt-2 border-t border-[#2A2A2A]/60">
                      <span className="text-[12px] font-semibold text-[#9A9A9A] block">
                        أحدث فيديوهاتك
                      </span>
                      {ytContentSummary.recent_items.slice(0, 4).map((item: any) => (
                        <a
                          key={item.id}
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-[14px] bg-[#050505] px-3 py-2.5 min-h-[48px] flex items-center justify-between gap-2 text-[14px]"
                        >
                          <span className="font-medium text-[#FFFFFF] truncate flex-1">
                            {item.title}
                          </span>
                          <span className="font-display text-[12px] font-bold text-[#C4FF00] shrink-0 flex items-center gap-1">
                            <Eye className="w-3.5 h-3.5" />
                            <bdi>{item.views !== null ? formatNumber(item.views) : "—"}</bdi>
                          </span>
                        </a>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[14px] text-[#9A9A9A] leading-relaxed">
                  {activeYtConn
                    ? "قناتك مربوطة — اضغط «تحديث» فوق عشان نسحب آخر أرقامك."
                    : "اربط قناتك عشان تشوف مرات الظهور، نسبة النقر، ومتوسط المشاهدة."}
                </p>
              )}
            </div>
          </section>
        )}

      {/* 2. بطاقات المنصات الاجتماعية المفعّلة والمربوطة */}
      {socialPlatformsToShow.map((plat) => {
        const activeConn = mpConns.find((c: any) => c.platform === plat && c.status === "active");
        const sum = mpSummaries?.[plat];
        const hasItems = (sum?.items_count || 0) > 0;

        if (selectedPlatform === "all" && !activeConn && !hasItems) return null;

        const isSyncing = syncingPlatform === plat;

        return (
          <section key={plat} className="vanta-bento-tile bg-[#141414] animate-rise">
            <div className="bg-[#1D1D1D] px-4 pt-4 pb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-[16px] font-bold text-[#FFFFFF]">{PLATFORM_LABELS[plat]}</h2>
                  {activeConn && <span className="w-2 h-2 rounded-full bg-[#00BB7F] vanta-pulse-dot" />}
                </div>
                <p className="text-[12px] font-medium text-[#9A9A9A] truncate mt-0.5">
                  {activeConn
                    ? activeConn.account_name || activeConn.account_handle || activeConn.external_account_id
                    : "مش مربوط لسه"}
                  {activeConn?.last_synced_at
                    ? ` · آخر تحديث ${formatDateArabic(activeConn.last_synced_at)}`
                    : ""}
                </p>
              </div>

              {activeConn ? (
                <button
                  type="button"
                  onClick={() => onSyncPlatform(plat, activeConn.id)}
                  disabled={isSyncing}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#141414] text-[12px] font-bold text-[#C4FF00] flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
                  <span>{isSyncing ? "جاري..." : "تحديث"}</span>
                </button>
              ) : (
                <Link
                  href="/account#connect"
                  className="min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Link2 className="w-4 h-4" />
                  <span>ربط</span>
                </Link>
              )}
            </div>

            <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />

            <div className="bg-[#141414] px-4 pb-4 pt-1 space-y-3">
              {hasItems ? (
                <>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <bdi className="block text-[20px] font-bold font-display text-[#FFFFFF]">
                        {formatNumber(sum.items_count)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">منشور</span>
                    </div>
                    <div className="border-x border-[#2A2A2A]/70">
                      <bdi className="block text-[20px] font-bold font-display text-[#C4FF00]">
                        {formatNumber(sum.total_views)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">مشاهدة</span>
                    </div>
                    <div>
                      <bdi className="block text-[20px] font-bold font-display text-[#FFFFFF]">
                        {formatNumber((sum.total_likes || 0) + (sum.total_comments || 0))}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">تفاعل</span>
                    </div>
                  </div>

                  {sum.recent_items?.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[#2A2A2A]/60">
                      {sum.recent_items
                        .slice(0, selectedPlatform === "all" ? 2 : 5)
                        .map((item: any) => (
                          <a
                            key={item.id}
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-[12px] bg-[#050505] px-3 py-2.5 min-h-[46px] flex items-center justify-between gap-2 text-[13px]"
                          >
                            <span className="font-medium text-[#FFFFFF] truncate flex-1">
                              {item.title}
                            </span>
                            <div className="flex items-center gap-2 text-[12px] font-display text-[#9A9A9A] shrink-0">
                              {item.views !== null && (
                                <span className="flex items-center gap-1 text-[#C4FF00] font-bold">
                                  <Eye className="w-3.5 h-3.5" />
                                  <bdi>{formatNumber(item.views)}</bdi>
                                </span>
                              )}
                              {item.likes !== null && (
                                <span className="flex items-center gap-0.5">
                                  <Heart className="w-3.5 h-3.5" />
                                  <bdi>{formatNumber(item.likes)}</bdi>
                                </span>
                              )}
                              {item.comments !== null && (
                                <span className="flex items-center gap-0.5">
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <bdi>{formatNumber(item.comments)}</bdi>
                                </span>
                              )}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </div>
                          </a>
                        ))}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[14px] text-[#9A9A9A] leading-relaxed">
                  {activeConn
                    ? `حساب ${PLATFORM_LABELS[plat]} مربوط — اضغط «تحديث» عشان نسحب أحدث منشوراتك.`
                    : `اربط حساب ${PLATFORM_LABELS[plat]} لعرض أداء منشوراتك هنا.`}
                </p>
              )}
            </div>
          </section>
        );
      })}

      {/* 2.5. بطاقة ذكاء الخوارزمية الخاصة بالمنصة المختارة */}
      {selectedPlatform === "youtube" && activeYtConn && ytContentSummary?.items_count > 0 && (
        <PlatformAlgorithmCard
          platform="youtube"
          summary={ytContentSummary}
          ytAvgCtr={ytSummary?.avg_ctr ?? null}
          ytAvgWatchSec={ytSummary?.avg_watch_sec ?? null}
        />
      )}
      {selectedPlatform !== "all" &&
        selectedPlatform !== "youtube" &&
        (mpSummaries?.[selectedPlatform]?.items_count || 0) > 0 && (
          <PlatformAlgorithmCard
            platform={selectedPlatform}
            summary={mpSummaries[selectedPlatform]}
          />
        )}

      {/* 3. تشخيص سريع (بطاقة واحدة واضحة) */}
      {predictions && funnel?.diagnosis && (
        <section className="vanta-tonal-card p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-bold text-[#FFFFFF]">خلاصة الأداء</span>
            {funnel.bottleneck && <Badge tone="amber">{funnel.bottleneck}</Badge>}
          </div>
          <p className="text-[14px] text-[#9A9A9A] leading-relaxed">{funnel.diagnosis}</p>
        </section>
      )}

      {/* 4. فرص إعلانية نشطة إن وجدت */}
      {adCampaigns.length > 0 && (
        <section className="vanta-bento-tile bg-[#141414]">
          <div className="bg-[#C4FF00] text-[#050505] px-4 py-3 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[15px] font-bold">
              <Megaphone className="w-4 h-4" />
              <span>فرص إعلانية متاحة لك</span>
            </span>
            <span className="text-[12px] font-bold font-display">{adCampaigns.length}</span>
          </div>
          <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={14} />
          <div className="p-4 pt-1 space-y-2">
            {adCampaigns.map((camp: any) => (
              <div key={camp.id} className="rounded-[12px] bg-[#050505] p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-bold text-[#FFFFFF]">
                    {camp.brand_name} — {camp.campaign_title}
                  </span>
                  <Badge tone="volt">{camp.payout_display}</Badge>
                </div>
                <p className="text-[12px] text-[#9A9A9A]">
                  الحد الأدنى: <bdi>{formatNumber(camp.min_p25_views)}</bdi> مشاهدة مستقرة
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. التفاصيل المتقدمة — مخفية حتى يطلبها المستخدم */}
      {(predictions || brandFit || buckets.length > 0) && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className="w-full min-h-[48px] px-4 rounded-[18px] bg-[#141414] text-[14px] font-semibold text-[#9A9A9A] hover:text-[#FFFFFF] flex items-center justify-between transition-colors"
          >
            <span>تفاصيل إضافية (التوقعات · الرعايات · المقارنة)</span>
            {advancedOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>

          {advancedOpen && (
            <div className="space-y-3 animate-fadeIn">
              {/* التوقعات */}
              {predictions && (
                <section className="vanta-tonal-card p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
                    <Clock className="w-4 h-4 text-[#C4FF00]" />
                    <span>توقعات من بياناتك</span>
                  </div>
                  <div className="space-y-2.5">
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
                        <div key={key} className="rounded-[14px] bg-[#050505] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {isActive ? (
                                <Unlock className="w-4 h-4 text-[#C4FF00] shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-[#666666] shrink-0" />
                              )}
                              <div className="min-w-0">
                                <p className="text-[14px] font-bold text-[#FFFFFF]">{title}</p>
                                <p className="text-[12px] text-[#9A9A9A]">{desc}</p>
                              </div>
                            </div>
                            <Badge tone={isActive ? "volt" : "neutral"}>
                              {isActive ? "جاهز" : `${Math.round(pct)}%`}
                            </Badge>
                          </div>

                          {isActive ? (
                            <div className="text-[13px] text-[#FFFFFF]">
                              {key === "best_time" && block?.best_window && (
                                <p className="font-bold text-[#C4FF00]">
                                  {block.best_window.day_ar} — {block.best_window.block_ar}
                                </p>
                              )}
                              {key === "topic" && block?.top_topics?.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {block.top_topics.slice(0, 4).map((t: any, idx: number) => (
                                    <Badge key={idx} tone="neutral">
                                      {t.topic}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              {key === "format" && block?.best_format && (
                                <p className="font-bold text-[#00BB7F]">
                                  الأقوى لحسابك:{" "}
                                  {block.best_format === "short" ? "فيديوهات قصيرة" : "فيديوهات طويلة"}
                                </p>
                              )}
                              {key === "outcome" && (
                                <p className="text-[#9A9A9A]">
                                  الأداء المعتاد محسوب تلقائياً من آخر منشوراتك.
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-1.5">
                              <ProgressBar percent={pct} color={pct >= 70 ? "#C4FF00" : "#666666"} />
                              <p className="text-[12px] text-[#9A9A9A]">
                                {gate?.progress_label || "لسه بنجمع بيانات كافية"}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* جاهزية البراندات والرعايات */}
              {brandFit && (
                <section className="vanta-tonal-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
                      <Briefcase className="w-4 h-4 text-[#C4FF00]" />
                      <span>جاهزيتك للرعايات</span>
                    </div>
                    <Badge tone={tierMeta.tone}>{tierMeta.label}</Badge>
                  </div>

                  <div className="rounded-[14px] bg-[#050505] p-3 flex items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <span className="text-[12px] text-[#9A9A9A] block">المشاهدات المستقرة</span>
                      <bdi className="text-[22px] font-bold font-display text-[#FFFFFF] block leading-none">
                        {formatNumber(brandFit.p25_stable_views || 0)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A] block">
                        {brandFit.has_oauth_demographics
                          ? "موثّقة من القناة مباشرة"
                          : "اربط قناتك لرفع دقة التقييم"}
                      </span>
                    </div>
                    <RingGauge
                      value={Number(brandFit.confidence_score || 0)}
                      max={100}
                      size={64}
                      strokeWidth={6}
                      color={brandFit.has_oauth_demographics ? "#00BB7F" : "#F99C00"}
                      label={`${Math.round(Number(brandFit.confidence_score || 0))}%`}
                      sublabel="دقة"
                    />
                  </div>

                  {verticals.length > 0 && (
                    <div className="space-y-2.5">
                      {verticals.slice(0, 4).map((v: any) => (
                        <BarRow
                          key={v.vertical_slug}
                          label={v.name_ar || v.name_en}
                          value={Number(v.fit_score || 0)}
                          max={99}
                          displayValue={`${v.fit_score}/99`}
                          color={Number(v.fit_score) >= 70 ? "#C4FF00" : "#00BB7F"}
                        />
                      ))}
                    </div>
                  )}

                  {brandFit.disclaimer && (
                    <p className="text-[12px] text-[#9A9A9A] leading-relaxed">
                      {brandFit.disclaimer}
                    </p>
                  )}
                </section>
              )}

              {/* مقارنة أداء المنصات */}
              {buckets.length > 0 && (
                <section className="vanta-tonal-card p-4 space-y-2.5">
                  <h3 className="text-[15px] font-bold text-[#FFFFFF]">مقارنة منصاتك ببعض</h3>
                  <p className="text-[12px] text-[#9A9A9A] leading-relaxed">
                    كل منصة بتتقارن بمتوسطها هي، عشان ما نظلمش منصة قصاد التانية.
                  </p>
                  <div className="space-y-2">
                    {buckets.map((b: any) => (
                      <div
                        key={b.bucket}
                        className="rounded-[12px] bg-[#050505] px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="text-[14px] font-bold text-[#FFFFFF]">
                            {PLATFORM_LABELS[b.platform] || b.platform} ·{" "}
                            {b.format === "short" ? "قصير" : b.format === "long" ? "طويل" : b.format}
                          </span>
                          <span className="block text-[12px] text-[#9A9A9A]">
                            <bdi>{b.sample_size}</bdi> منشور
                          </span>
                        </div>
                        <bdi className="text-[14px] font-bold font-display text-[#C4FF00]">
                          متوسط {formatNumber(b.median_views)}
                        </bdi>
                      </div>
                    ))}
                  </div>
                  {transfers.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      <span className="text-[12px] font-bold text-[#C4FF00] block">
                        مواضيع نجحت في أكتر من منصة
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {transfers.slice(0, 4).map((tr: any, i: number) => (
                          <Badge key={i} tone="neutral">
                            {tr.topic}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* أوزان القمع التفصيلية */}
              {funnel?.eligible && (
                <section className="vanta-tonal-card p-4 space-y-2.5">
                  <h3 className="text-[15px] font-bold text-[#FFFFFF]">إيه اللي بيأثر في مشاهداتك؟</h3>
                  <BarRow
                    label="العنوان والصورة المصغّرة"
                    value={Number(funnel.title_hook_weight || 0) * 100}
                    color="#C4FF00"
                  />
                  <BarRow
                    label="اختيار الموضوع"
                    value={Number(funnel.topic_weight || 0) * 100}
                    color="#FFFFFF"
                  />
                  <BarRow
                    label="الاحتفاظ بالمشاهد"
                    value={Number(funnel.retention_weight || 0) * 100}
                    color="#00BB7F"
                  />
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
