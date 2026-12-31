"use client";

import { useState } from "react";
import { formatNumber } from "@/lib/formatters";
import { Badge, BarRow, PrimaryButton, RingGauge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { StrategyBriefCard } from "@/components/vanta/intelligence/StrategyBriefCard";
import { RecommendationsLedger } from "@/components/vanta/intelligence/RecommendationsLedger";
import { ChevronDown, ChevronUp, ExternalLink, Eye, Flame, Search, Sparkles, Target } from "lucide-react";

const STARTER_TOPICS = ["تطوير الذات", "برمجة", "إدارة المال", "تصوير ومونتاج"];

export function IdeasTab({
  keyword,
  onKeywordChange,
  region,
  onRegionChange,
  format,
  onFormatChange,
  loadingResearch,
  researchData,
  onResearch,
  convertingKey,
  actionBusyKey,
  savedTitleKeys,
  onSaveBrief,
  onConvertIdea,
  onTestTitle,
  onToast,
  // سجل الأفكار المدمج داخل نفس التبويب (مستوى تنقل واحد)
  recStatus,
  onRecStatusChange,
  recsList,
  feedbackSummary,
  scanningMatches,
  onScanMatches,
  onConfirmMatch,
  onDismissMatch,
  onConvertSavedRec,
  onRejectRec,
  defaultShowLedger = false,
}: {
  keyword: string;
  onKeywordChange: (val: string) => void;
  region: string;
  onRegionChange: (val: string) => void;
  format: string;
  onFormatChange: (val: string) => void;
  loadingResearch: boolean;
  researchData: any;
  onResearch: (e?: React.FormEvent, overrideKeyword?: string) => void;
  convertingKey: string | null;
  actionBusyKey: string | null;
  savedTitleKeys: Record<string, boolean>;
  onSaveBrief: (brief: any) => void;
  onConvertIdea: (keyId: string, title: string, fmt?: string) => void;
  onTestTitle?: (title: string) => void;
  onToast: (msg: string) => void;
  recStatus: string;
  onRecStatusChange: (s: string) => void;
  recsList: any[];
  feedbackSummary: any;
  scanningMatches: boolean;
  onScanMatches: () => void;
  onConfirmMatch: (recId: number, contentItemId: number) => void;
  onDismissMatch: (recId: number) => void;
  onConvertSavedRec: (recId: number) => void;
  onRejectRec: (recId: number, reason: string) => void;
  defaultShowLedger?: boolean;
}) {
  const pendingCount = feedbackSummary?.pending_confirmations?.length || 0;
  const [ledgerOpen, setLedgerOpen] = useState(defaultShowLedger || pendingCount > 0);
  const opp = researchData?.opportunity;
  const breakdown = opp?.breakdown;

  return (
    <div className="space-y-3.5">
      {/* بطاقة البحث المقسومة بموجة */}
      <section className="vanta-bento-tile bg-[#141414] animate-rise">
        <div className="bg-[#1D1D1D] px-4 pt-4 pb-2.5 space-y-0.5">
          <h2 className="text-[16px] font-bold text-[#FFFFFF]">عايز تنشر عن إيه؟</h2>
          <p className="text-[12px] text-[#9A9A9A]">اكتب موضوع مجالك وهنطلعلك أفكار وعناوين قوية</p>
        </div>
        <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />

        <form onSubmit={(e) => onResearch(e)} className="bg-[#141414] px-4 pb-4 pt-1 space-y-2.5">
          <div className="relative">
            <input
              type="text"
              required
              value={keyword}
              onChange={(e) => onKeywordChange(e.target.value)}
              placeholder="مثال: برمجة، طبخ، تسويق..."
              className="clean-input w-full min-h-[48px] pr-3.5 pl-11 text-[15px] font-medium"
            />
            <Search className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="المنطقة"
              value={region}
              onChange={(e) => onRegionChange(e.target.value)}
              className="clean-input min-h-[44px] px-3 text-[13px] font-semibold"
            >
              <option value="EG">مصر</option>
              <option value="SA">السعودية</option>
              <option value="AE">الإمارات</option>
              <option value="US">أمريكا</option>
              <option value="GLOBAL">عالمي</option>
            </select>

            <select
              aria-label="الشكل"
              value={format}
              onChange={(e) => onFormatChange(e.target.value)}
              className="clean-input min-h-[44px] px-3 text-[13px] font-semibold"
            >
              <option value="all">الكل</option>
              <option value="shorts">فيديو قصير</option>
              <option value="long">فيديو طويل</option>
            </select>
          </div>

          <PrimaryButton type="submit" loading={loadingResearch} className="rounded-full">
            <Sparkles className="w-4 h-4" />
            <span>هات أفكار دلوقتي</span>
          </PrimaryButton>

          {!researchData && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {STARTER_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => onResearch(undefined, topic)}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#050505] text-[12px] font-semibold text-[#9A9A9A] hover:text-[#FFFFFF]"
                >
                  {topic}
                </button>
              ))}
            </div>
          )}
        </form>
      </section>

      {/* نتائج البحث */}
      {researchData && (
        <div className="space-y-3.5 animate-rise">
          {opp && (
            <section className="vanta-bento-tile bg-[#141414]">
              <div className="bg-[#C4FF00] text-[#050505] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-[12px] font-bold text-[#050505]/70 block">
                    تقييم فرصة «{researchData.keyword}»
                  </span>
                  <p className="text-[15px] font-bold truncate">
                    {opp.demand_gated ? "الطلب محدود حالياً" : "فرصة حلوة للنشر"} · دقة{" "}
                    {opp.confidence_score}%
                  </p>
                </div>
                <RingGauge
                  value={Number(opp.opportunity_score || 0)}
                  max={99}
                  size={56}
                  strokeWidth={5}
                  color="#050505"
                  label={String(Math.round(Number(opp.opportunity_score || 0)))}
                />
              </div>
              <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />
              <div className="p-4 pt-1 space-y-2.5">
                {breakdown && (
                  <div className="space-y-2">
                    <BarRow label="حجم الطلب" value={Number(breakdown.demand || 0)} color="#C4FF00" />
                    <BarRow label="قلة المنافسة" value={Number(breakdown.supply_gap || 0)} color="#00BB7F" />
                    <BarRow label="مناسبتها لقناتك" value={Number(breakdown.channel_gap || 0)} color="#FFFFFF" />
                  </div>
                )}
              </div>
            </section>
          )}

          {researchData.suggestions?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {researchData.suggestions.slice(0, 6).map((s: string, i: number) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onResearch(undefined, s)}
                  className="min-h-[44px] px-3.5 rounded-full bg-[#141414] text-[13px] font-semibold text-[#FFFFFF] hover:bg-[#1D1D1D]"
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {researchData.strategy_briefs?.length > 0
            ? researchData.strategy_briefs.map((brief: any, idx: number) => (
                <StrategyBriefCard
                  key={`${brief.angle_tag}-${idx}`}
                  brief={brief}
                  saving={actionBusyKey === `save-${brief.angle_tag}-${brief.primary_title}`}
                  converting={convertingKey === `brief-${idx}`}
                  saved={Boolean(savedTitleKeys[brief.primary_title])}
                  onSave={() => onSaveBrief(brief)}
                  onConvert={() =>
                    onConvertIdea(`brief-${idx}`, brief.primary_title, brief.target_format)
                  }
                  onTestTitle={onTestTitle}
                  onCopyTitle={() => onToast("تم نسخ العنوان")}
                />
              ))
            : researchData.ideas?.map((idea: any) => (
                <article key={idea.id} className="vanta-tonal-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="volt">{idea.framework}</Badge>
                    <bdi className="text-[12px] font-bold font-display text-[#C4FF00]">
                      قوة {idea.ctr_score}/99
                    </bdi>
                  </div>
                  <h4 className="text-[16px] font-bold text-[#FFFFFF]">{idea.title}</h4>
                  <p className="text-[14px] text-[#9A9A9A]">{idea.hook}</p>
                  <PrimaryButton
                    className="rounded-full"
                    loading={convertingKey === `idea-${idea.id}`}
                    onClick={() => onConvertIdea(`idea-${idea.id}`, idea.title, idea.format)}
                  >
                    <Target className="w-4 h-4 stroke-[2.4]" />
                    <span>حوّلها لخطة</span>
                  </PrimaryButton>
                </article>
              ))}

          {researchData.videos?.length > 0 && (
            <section className="vanta-tonal-card p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
                <Flame className="w-4 h-4 text-[#C4FF00]" />
                <span>فيديوهات نجحت أضعاف المعتاد</span>
              </div>
              {researchData.videos.slice(0, 5).map((v: any) => (
                <a
                  key={v.id}
                  href={v.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-[12px] bg-[#050505] p-3 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#FFFFFF] leading-snug">{v.title}</p>
                    <p className="text-[12px] text-[#9A9A9A] mt-0.5 flex items-center gap-1.5">
                      <span className="truncate">{v.channel_title}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-display shrink-0">
                        <Eye className="w-3.5 h-3.5 text-[#C4FF00]" />
                        <bdi>{formatNumber(v.views)}</bdi>
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Badge tone="volt">{v.outlier_ratio}x</Badge>
                    <ExternalLink className="w-3.5 h-3.5 text-[#666666]" />
                  </div>
                </a>
              ))}
            </section>
          )}
        </div>
      )}

      {/* سجل الأفكار المحفوظة والنتائج — مدمج هنا وقابل للطي */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setLedgerOpen((prev) => !prev)}
          className="w-full min-h-[48px] px-4 rounded-[18px] bg-[#141414] text-[14px] font-bold text-[#FFFFFF] flex items-center justify-between"
        >
          <span className="flex items-center gap-2">
            <span>أفكارك المحفوظة والنتائج</span>
            {pendingCount > 0 && <Badge tone="volt">{pendingCount} للتأكيد</Badge>}
          </span>
          {ledgerOpen ? <ChevronUp className="w-5 h-5 text-[#9A9A9A]" /> : <ChevronDown className="w-5 h-5 text-[#9A9A9A]" />}
        </button>

        {ledgerOpen && (
          <div className="animate-fadeIn">
            <RecommendationsLedger
              activeStatus={recStatus}
              onStatusChange={onRecStatusChange}
              recommendations={recsList}
              feedbackSummary={feedbackSummary}
              busyKey={actionBusyKey}
              scanning={scanningMatches}
              onScanMatches={onScanMatches}
              onConfirmMatch={onConfirmMatch}
              onDismissMatch={onDismissMatch}
              onConvertRec={onConvertSavedRec}
              onRejectRec={onRejectRec}
              onMakePartTwo={(topic) => {
                if (topic) onResearch(undefined, topic);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
