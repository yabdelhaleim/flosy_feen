"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createWorkspace } from "@/lib/videoWorkspace";
import { extractQuickTopic } from "@/lib/taskLinks";
import { formatNumber } from "@/lib/formatters";
import { Badge, BarRow } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import {
  Bookmark,
  Clapperboard,
  Clock,
  ExternalLink,
  Eye,
  Flame,
  MessageCircle,
  Share2,
  Sparkles,
  TrendingUp,
} from "lucide-react";

type SupportedPlatform = "youtube" | "instagram" | "facebook" | "tiktok";

const ALGO_META: Record<
  SupportedPlatform,
  {
    nameAr: string;
    focusLabel: string;
    signals: string[];
  }
> = {
  youtube: {
    nameAr: "يوتيوب",
    focusLabel: "خوارزمية يوتيوب بتركّز على:",
    signals: ["نسبة النقر (العنوان + الصورة المصغّرة)", "متوسط المشاهدة وأول 30 ثانية"],
  },
  instagram: {
    nameAr: "إنستجرام",
    focusLabel: "خوارزمية إنستجرام بتركّز على:",
    signals: ["الحفظ والمشاركة", "قوة أول ثانية في الريلز", "التفاعل في أول ساعة"],
  },
  facebook: {
    nameAr: "فيسبوك",
    focusLabel: "خوارزمية فيسبوك بتركّز على:",
    signals: ["النقاش في التعليقات", "المشاركات", "مشاهدة أول 3 ثواني"],
  },
  tiktok: {
    nameAr: "تيك توك",
    focusLabel: "خوارزمية تيك توك بتركّز على:",
    signals: ["إكمال الفيديو وإعادة المشاهدة", "معدل التفاعل في أول ساعة"],
  },
};

const FORMAT_AR: Record<string, string> = {
  reel: "ريلز",
  video: "فيديو",
  short: "قصير",
  shorts: "قصير",
  long: "طويل",
  carousel: "كاروسيل",
  static: "صورة",
  live: "لايف",
  unknown: "عام",
};

/**
 * بطاقة ذكاء خوارزمية كل منصة لوحدها — تقرأ من PlatformSummaryBuilder (100% حقيقية بدون AI)
 */
export function PlatformAlgorithmCard({
  platform,
  summary,
  ytAvgCtr,
  ytAvgWatchSec,
}: {
  platform: SupportedPlatform;
  summary: any;
  ytAvgCtr?: number | null;
  ytAvgWatchSec?: number | null;
}) {
  const router = useRouter();
  const meta = ALGO_META[platform];

  const items: any[] = summary?.recent_items || [];
  const topItems: any[] = summary?.top_items || [];
  const weakItems: any[] = summary?.weak_items || [];
  const formatBreakdown: any[] = summary?.format_breakdown || [];
  const posting = summary?.posting_insights;
  const serverSignal = summary?.algorithm_signals;

  if (!summary || (summary.items_count || 0) === 0) return null;

  const totalViews = Number(summary.total_views || 0);
  const avgViews = summary.avg_views !== null && summary.avg_views !== undefined ? Number(summary.avg_views) : null;
  const totalLikes = Number(summary.total_likes || 0);
  const totalComments = Number(summary.total_comments || 0);
  const totalShares = Number(summary.total_shares || 0);
  const totalSaves = Number(summary.total_saves || 0);
  const totalReach = Number(summary.total_reach || 0);

  const engRate =
    summary.engagement_rate !== null && summary.engagement_rate !== undefined
      ? Number(summary.engagement_rate)
      : totalViews > 0
        ? ((totalLikes + totalComments + totalShares + totalSaves) / totalViews) * 100
        : null;

  const saveRate = summary.save_rate !== null && summary.save_rate !== undefined ? Number(summary.save_rate) : null;
  const shareRate = summary.share_rate !== null && summary.share_rate !== undefined ? Number(summary.share_rate) : null;
  const discussionRate =
    summary.discussion_rate !== null && summary.discussion_rate !== undefined
      ? Number(summary.discussion_rate)
      : null;

  const topItem = topItems[0] || items[0];
  const weakItem = weakItems[0] || null;
  const bestFormat = formatBreakdown[0];
  const maxFmtAvg = formatBreakdown.length > 0 ? Math.max(...formatBreakdown.map((f) => Number(f.avg_views || 0)), 1) : 1;

  // تشخيص الخوارزمية (نستخدم المخرجات الدقيقة من السيرفر + قاعدة CTR الخاصة بيوتيوب)
  let headline = serverSignal?.headline || `ملخص أداء ${meta.nameAr}`;
  let actionTip =
    serverSignal?.action_tip ||
    "كمّل نشر وتحديث عشان تظهرلك أنماط التوقيت والشكل الأنجح.";

  if (platform === "youtube" && ytAvgCtr !== null && ytAvgCtr !== undefined && ytAvgCtr < 4) {
    headline = `نسبة النقر (${ytAvgCtr}%) أقل من المطلوب`;
    actionTip = "المشاهدين بيشوفوا الفيديو بس مش بيضغطوا — اختبر عنوان أقوى ونص صورة مصغّرة مختصر (2–4 كلمات) قبل النشر الجاي.";
  } else if (platform === "youtube" && ytAvgWatchSec !== null && ytAvgWatchSec !== undefined && ytAvgWatchSec < 60 && ytAvgWatchSec > 0) {
    headline = `متوسط المشاهدة (${ytAvgWatchSec} ث) محتاج تقوية البداية`;
    actionTip = "أول 30 ثانية بتحدد انتشار الفيديو في يوتيوب — ادخل في الوعد والنتيجة فوراً وشيل المقدمات الطويلة.";
  }

  const engVerdict =
    engRate === null ? "—" : engRate >= 5 ? "ممتاز" : engRate >= 2.5 ? "كويس" : "محتاج دفعة";

  const openImproveRoom = (title: string) => {
    const ws = createWorkspace({
      name: title,
      approvedTitle: title,
      platform: platform === "tiktok" ? "youtube" : platform,
      format: platform === "instagram" || platform === "tiktok" ? "short" : "long",
    });
    router.push(`/videos/${ws.id}`);
  };

  return (
    <div className="space-y-3.5 animate-rise">
      {/* 1. بطاقة تشخيص خوارزمية المنصة */}
      <section className="vanta-bento-tile bg-[#141414]">
        <div className="bg-[#C4FF00] text-[#050505] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp className="w-4 h-4 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold truncate">ذكاء خوارزمية {meta.nameAr}</h3>
              <p className="text-[12px] font-semibold text-[#050505]/75 truncate">
                من آخر {summary.items_count} منشور حقيقي
              </p>
            </div>
          </div>
          {engRate !== null && (
            <Badge
              tone="neutral"
              className="bg-[#050505] text-[#C4FF00] border-[#050505] font-display shrink-0"
            >
              تفاعل {engRate.toFixed(1)}%
            </Badge>
          )}
        </div>

        <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={14} parallax />

        <div className="p-4 pt-1 space-y-3">
          {/* المؤشرات الأساسية للمنصة */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[12px] bg-[#050505] py-2 px-1">
              <bdi className="block text-[16px] font-bold font-display text-[#FFFFFF]">
                {avgViews !== null ? formatNumber(avgViews) : "—"}
              </bdi>
              <span className="text-[12px] text-[#9A9A9A]">متوسط المشاهدة</span>
            </div>
            <div className="rounded-[12px] bg-[#050505] py-2 px-1">
              <bdi className="block text-[16px] font-bold font-display text-[#C4FF00]">
                {engVerdict}
              </bdi>
              <span className="text-[12px] text-[#9A9A9A]">جودة التفاعل</span>
            </div>
            <div className="rounded-[12px] bg-[#050505] py-2 px-1">
              <bdi className="block text-[16px] font-bold font-display text-[#FFFFFF]">
                {bestFormat ? FORMAT_AR[bestFormat.format] || "عام" : "—"}
              </bdi>
              <span className="text-[12px] text-[#9A9A9A]">أقوى شكل</span>
            </div>
          </div>

          {/* مؤشرات الخوارزمية الخاصة بكل منصة (حفظ / مشاركة / وصول / نقاش) */}
          {(platform === "instagram" || platform === "facebook") && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[12px] bg-[#050505] py-2 px-1 space-y-0.5">
                <span className="inline-flex items-center justify-center gap-1 text-[12px] text-[#9A9A9A]">
                  {platform === "instagram" ? <Bookmark className="w-3.5 h-3.5 text-[#C4FF00]" /> : <MessageCircle className="w-3.5 h-3.5 text-[#C4FF00]" />}
                  {platform === "instagram" ? "الحفظ" : "التعليقات"}
                </span>
                <bdi className="block text-[15px] font-bold font-display text-[#FFFFFF]">
                  {platform === "instagram"
                    ? `${formatNumber(totalSaves)}${saveRate !== null && totalSaves > 0 ? ` (${saveRate.toFixed(1)}%)` : ""}`
                    : `${formatNumber(totalComments)}${discussionRate !== null && totalComments > 0 ? ` (${discussionRate.toFixed(1)}%)` : ""}`}
                </bdi>
              </div>
              <div className="rounded-[12px] bg-[#050505] py-2 px-1 space-y-0.5">
                <span className="inline-flex items-center justify-center gap-1 text-[12px] text-[#9A9A9A]">
                  <Share2 className="w-3.5 h-3.5 text-[#00BB7F]" />
                  المشاركات
                </span>
                <bdi className="block text-[15px] font-bold font-display text-[#FFFFFF]">
                  {formatNumber(totalShares)}
                  {shareRate !== null && totalShares > 0 ? ` (${shareRate.toFixed(1)}%)` : ""}
                </bdi>
              </div>
              <div className="rounded-[12px] bg-[#050505] py-2 px-1 space-y-0.5">
                <span className="inline-flex items-center justify-center gap-1 text-[12px] text-[#9A9A9A]">
                  <Eye className="w-3.5 h-3.5 text-[#9A9A9A]" />
                  الوصول
                </span>
                <bdi className="block text-[15px] font-bold font-display text-[#FFFFFF]">
                  {totalReach > 0 ? formatNumber(totalReach) : "—"}
                </bdi>
              </div>
            </div>
          )}

          {/* تشخيص وخطوة عملية مباشرة */}
          <div className="rounded-[14px] bg-[#050505] p-3 space-y-1 border-r-2 border-[#C4FF00]">
            <p className="text-[13px] font-bold text-[#C4FF00]">{headline}</p>
            <p className="text-[13px] text-[#FFFFFF] leading-relaxed">{actionTip}</p>
          </div>

          {/* إشارات الخوارزمية */}
          <div className="space-y-1">
            <span className="text-[12px] font-semibold text-[#9A9A9A] block">{meta.focusLabel}</span>
            <div className="flex flex-wrap gap-1.5">
              {meta.signals.map((sig) => (
                <Badge key={sig} tone="neutral">
                  {sig}
                </Badge>
              ))}
            </div>
          </div>

          {/* أزرار تنفيذ فورية */}
          {topItem && (
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <Link
                href={`/channel?tab=ideas&q=${encodeURIComponent(extractQuickTopic(topItem.title) || topItem.title.slice(0, 20))}`}
                className="min-h-[44px] px-2.5 rounded-full bg-[#C4FF00] text-[#050505] text-[12px] font-bold flex items-center justify-center gap-1 text-center"
              >
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>فكرة زي الأنجح</span>
              </Link>

              <button
                type="button"
                onClick={() => openImproveRoom((weakItem || topItem).title)}
                className="min-h-[44px] px-2.5 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[12px] font-bold flex items-center justify-center gap-1 text-center"
              >
                {weakItem ? (
                  <>
                    <Clapperboard className="w-3.5 h-3.5 text-[#C4FF00] shrink-0" />
                    <span>طوّر الأضعف</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#C4FF00] shrink-0" />
                    <span>افتح غرفة فيديو</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. مقارنة أشكال المحتوى جوه المنصة نفسها */}
      {formatBreakdown.length >= 2 && (
        <section className="vanta-tonal-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-bold text-[#FFFFFF]">أنهي شكل بينجح أكتر على {meta.nameAr}؟</h3>
            <span className="text-[12px] text-[#9A9A9A]">متوسط المشاهدات</span>
          </div>
          <div className="space-y-2.5">
            {formatBreakdown.map((f, idx) => (
              <BarRow
                key={f.format}
                label={`${FORMAT_AR[f.format] || f.format} (${f.count} منشور)`}
                value={Number(f.avg_views || 0)}
                max={maxFmtAvg}
                displayValue={formatNumber(Number(f.avg_views || 0))}
                hint={f.engagement_rate !== null ? `معدل التفاعل: ${f.engagement_rate}%` : undefined}
                color={idx === 0 ? "#C4FF00" : "#00BB7F"}
              />
            ))}
          </div>
        </section>
      )}

      {/* 3. مؤشر أفضل وقت نشر (مبني على منشوراتك الفعلية) */}
      {posting?.best_window && (
        <section className="vanta-tonal-card px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#1D1D1D] text-[#C4FF00] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <span className="text-[12px] text-[#9A9A9A] block">
                {posting.is_early ? "أفضل وقت نشر مبدئي" : "أفضل وقت نشر موثّق"}
              </span>
              <p className="text-[14px] font-bold text-[#FFFFFF] truncate">
                {posting.best_window.day_ar} · {posting.best_window.block_ar}
              </p>
            </div>
          </div>
          <div className="text-left shrink-0">
            <bdi className="block text-[14px] font-bold font-display text-[#C4FF00]">
              {formatNumber(posting.best_window.avg_views)}
            </bdi>
            <span className="text-[12px] text-[#9A9A9A]">متوسط</span>
          </div>
        </section>
      )}

      {/* 4. أنجح وأضعف المنشورات من الكتالوج كله */}
      {topItems.length > 0 && (
        <section className="vanta-tonal-card p-4 space-y-2.5">
          <h3 className="text-[14px] font-bold text-[#FFFFFF]">أعلى {meta.nameAr} أداءً</h3>
          <div className="space-y-1.5">
            {topItems.map((it) => (
              <a
                key={it.id}
                href={it.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-[12px] bg-[#050505] px-3 py-2.5 min-h-[46px] flex items-center justify-between gap-2 text-[13px]"
              >
                <span className="font-medium text-[#FFFFFF] truncate flex-1">{it.title}</span>
                <span className="flex items-center gap-1.5 text-[12px] font-bold font-display text-[#C4FF00] shrink-0">
                  <Eye className="w-3.5 h-3.5" />
                  <bdi>{formatNumber(Number(it.views || 0))}</bdi>
                  <ExternalLink className="w-3.5 h-3.5 text-[#666666]" />
                </span>
              </a>
            ))}
          </div>

          {weakItems.length > 0 && (
            <div className="pt-2 border-t border-[#2A2A2A]/70 space-y-1.5">
              <span className="text-[12px] font-semibold text-[#9A9A9A] block">
                الأقل أداءً (اضغط لتحسين الفكرة في غرفة فيديو)
              </span>
              {weakItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => openImproveRoom(it.title)}
                  className="w-full rounded-[12px] bg-[#050505] px-3 py-2.5 min-h-[46px] flex items-center justify-between gap-2 text-[13px] text-right"
                >
                  <span className="font-medium text-[#9A9A9A] truncate flex-1">{it.title}</span>
                  <span className="flex items-center gap-1.5 text-[12px] font-bold text-[#F99C00] shrink-0">
                    <bdi className="font-display">{formatNumber(Number(it.views || 0))}</bdi>
                    <span>طوّره</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
