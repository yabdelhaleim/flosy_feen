"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  activeAdsApi,
  brandFitApi,
  copilotApi,
  getUser,
  multiPlatformApi,
  predictiveApi,
  studioApi,
  youtubeOAuthApi,
} from "@/lib/api";
import { formatNumber } from "@/lib/formatters";
import GrowthWorkspaceNav from "@/components/GrowthWorkspaceNav";
import {
  AppBar,
  Badge,
  BarRow,
  Card,
  EmptyState,
  MetricTile,
  PrimaryButton,
  RingGauge,
  SectionHeader,
  Toast,
} from "@/components/ui";
import {
  IntelligenceOverview,
  type IntelPlatform,
} from "@/components/vanta/intelligence/IntelligenceOverview";
import { RecommendationsLedger } from "@/components/vanta/intelligence/RecommendationsLedger";
import { StrategyBriefCard } from "@/components/vanta/intelligence/StrategyBriefCard";
import {
  BarChart2,
  BookmarkCheck,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Eye,
  Flame,
  KeyRound,
  Link2,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Video,
} from "lucide-react";

type StudioTab = "research" | "intelligence" | "ledger" | "channel" | "scorer" | "study";

const STARTER_TOPICS = ["تطوير الذات", "برمجة", "إدارة المال", "تصوير ومونتاج"];

function StudioHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<StudioTab>("research");
  const [domainFilter, setDomainFilter] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  // 1. بحث الأفكار والخطط
  const [keyword, setKeyword] = useState("");
  const [region, setRegion] = useState("EG");
  const [format, setFormat] = useState("all");
  const [loadingResearch, setLoadingResearch] = useState(false);
  const [researchData, setResearchData] = useState<any>(null);
  const [convertingKey, setConvertingKey] = useState<string | null>(null);
  const [savedTitleKeys, setSavedTitleKeys] = useState<Record<string, boolean>>({});

  // 2. سجل التوصيات والنتائج
  const [recStatus, setRecStatus] = useState<string>("saved");
  const [recsList, setRecsList] = useState<any[]>([]);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [scanningMatches, setScanningMatches] = useState(false);
  const [feedbackSummary, setFeedbackSummary] = useState<any>(null);

  // 3. مركز ذكاء القناة (Phases 6–10)
  const [loadingIntel, setLoadingIntel] = useState(true);
  const [selectedIntelPlatform, setSelectedIntelPlatform] = useState<IntelPlatform>("all");
  const [oauthStatus, setOauthStatus] = useState<any>(null);
  const [mpStatus, setMpStatus] = useState<any>(null);
  const [brandFit, setBrandFit] = useState<any>(null);
  const [predictions, setPredictions] = useState<any>(null);
  const [activeAds, setActiveAds] = useState<any>(null);
  const [syncingPlatform, setSyncingPlatform] = useState<string | null>(null);

  // 4. فاحص القنوات
  const [channelInput, setChannelInput] = useState("");
  const [loadingChannel, setLoadingChannel] = useState(false);
  const [channelData, setChannelData] = useState<any>(null);
  const [channelError, setChannelError] = useState("");

  // 5. مقيّم العناوين
  const [titleInput, setTitleInput] = useState("");
  const [titleScoreData, setTitleScoreData] = useState<any>(null);
  const [scoringTitle, setScoringTitle] = useState(false);

  // 6. ملخص المذاكرة والكورسات
  const [videoUrl, setVideoUrl] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [studyResult, setStudyResult] = useState<any>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  }, []);

  // مزامنة التبويب مع رابط URL عند التنقل من GrowthWorkspaceNav أو روابط خارجية
  useEffect(() => {
    const tabParam = searchParams.get("tab") as StudioTab | null;
    const domParam = searchParams.get("domain");
    if (
      tabParam === "research" ||
      tabParam === "intelligence" ||
      tabParam === "ledger" ||
      tabParam === "channel" ||
      tabParam === "scorer" ||
      tabParam === "study"
    ) {
      setActiveTab(tabParam);
    }
    setDomainFilter(domParam || null);
  }, [searchParams]);

  const loadIntelligence = useCallback(async (platformForPred: IntelPlatform = "all") => {
    setLoadingIntel(true);
    const predPlat = platformForPred === "all" ? "youtube" : platformForPred;
    try {
      const [yt, mp, bf, pr, ads] = await Promise.all([
        youtubeOAuthApi.getStatus().catch(() => null),
        multiPlatformApi.getStatus().catch(() => null),
        brandFitApi.evaluate().catch(() => null),
        predictiveApi.get(predPlat).catch(() => null),
        activeAdsApi.list().catch(() => null),
      ]);
      setOauthStatus(yt);
      setMpStatus(mp);
      setBrandFit(bf);
      setPredictions(pr);
      setActiveAds(ads);
    } finally {
      setLoadingIntel(false);
    }
  }, []);

  const loadRecs = useCallback(async (status: string) => {
    try {
      const list = await studioApi.getRecommendations(status);
      setRecsList(list || []);
    } catch {
      setRecsList([]);
    }
  }, []);

  useEffect(() => {
    if (!getUser()) {
      router.push("/auth/login");
      return;
    }
    loadIntelligence();
    loadRecs("saved");
    studioApi.getFeedbackSummary().then((sum) => setFeedbackSummary(sum || null)).catch(() => {});
  }, [router, loadIntelligence, loadRecs]);

  const switchTab = (next: StudioTab) => {
    setActiveTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`/goals/studio?${params.toString()}`, { scroll: false });
  };

  const handleRecStatusChange = (status: string) => {
    setRecStatus(status);
    loadRecs(status);
  };

  const handleSelectIntelPlatform = async (plat: IntelPlatform) => {
    setSelectedIntelPlatform(plat);
    const predPlat = plat === "all" ? "youtube" : plat;
    const pr = await predictiveApi.get(predPlat).catch(() => null);
    if (pr) setPredictions(pr);
  };

  const handleSyncPlatform = async (
    platform: "youtube" | "instagram" | "facebook" | "tiktok",
    connectionId?: number
  ) => {
    setSyncingPlatform(platform);
    try {
      if (platform === "youtube") {
        const res = await youtubeOAuthApi.syncNow(connectionId);
        showToast(res?.message || "تم تحديث تحليلات يوتيوب بنجاح");
      } else {
        const res = await multiPlatformApi.syncNow(platform, connectionId);
        const count = res?.data?.items_synced;
        showToast(
          count !== undefined
            ? `تم سحب وتحديث ${count} منشور من ${platform}`
            : res?.message || "تم تحديث البيانات بنجاح"
        );
      }
      await loadIntelligence(selectedIntelPlatform);
    } catch (err: any) {
      showToast(err?.message || "تعذر تحديث التحليلات حالياً");
    } finally {
      setSyncingPlatform(null);
    }
  };

  const handleResearch = async (e?: React.FormEvent, overrideKeyword?: string) => {
    if (e) e.preventDefault();
    const q = (overrideKeyword ?? keyword).trim();
    if (!q) return;
    if (overrideKeyword) setKeyword(overrideKeyword);

    setLoadingResearch(true);
    try {
      const data = await studioApi.research({ keyword: q, region, format });
      setResearchData(data);
    } catch (err: any) {
      showToast(err?.message || "تعذر جلب البيانات");
    } finally {
      setLoadingResearch(false);
    }
  };

  const handleConvertIdea = async (keyId: string, title: string, fmt?: string) => {
    setConvertingKey(keyId);
    try {
      const res = await studioApi.convertToGoal({
        title,
        format: fmt === "shorts" || fmt === "short" ? "shorts" : "long",
      });
      showToast(res.message || "تم تحويل الفكرة لخطة في أهدافي");
    } catch (err: any) {
      showToast(err?.message || "تعذر إنشاء الهدف");
    } finally {
      setConvertingKey(null);
    }
  };

  const handleSaveBrief = async (brief: any) => {
    const key = `save-${brief.angle_tag}-${brief.primary_title}`;
    setActionBusyKey(key);
    try {
      const res = await studioApi.saveRecommendation({
        platform: "youtube",
        target_format: brief.target_format || "long",
        duration_bucket: brief.duration_bucket,
        topic_label: brief.topic_label || keyword,
        edited_title: brief.primary_title,
        angle_tag: brief.angle_tag,
        hook_pattern: brief.hook_pattern,
        title_candidates_json: brief.title_candidates_json,
        script_outline_json: brief.script_outline_json,
        opportunity_score: brief.opportunity_score,
        confidence_score: brief.confidence_score,
        reasons_json: brief.reasons_json,
      });
      setSavedTitleKeys((prev) => ({ ...prev, [brief.primary_title]: true }));
      if (recStatus === "saved" && res.data) {
        setRecsList((prev) => [res.data, ...prev]);
      }
      showToast(res.message || "تم حفظ الخطة في السجل");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ التوصية");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleRejectRec = async (recId: number, reason: string) => {
    setActionBusyKey(`rej-${recId}`);
    try {
      const res = await studioApi.rejectRecommendation(recId, reason);
      setRecsList((prev) => prev.filter((r) => r.id !== recId));
      studioApi.getFeedbackSummary().then((sum) => setFeedbackSummary(sum || null)).catch(() => {});
      showToast(res.message || "تم تسجيل السبب وتحديث التفضيلات");
    } catch (err: any) {
      showToast(err?.message || "تعذر التجاهل");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleConvertSavedRec = async (recId: number) => {
    setActionBusyKey(`goal-${recId}`);
    try {
      const res = await studioApi.convertRecommendationToGoal(recId);
      setRecsList((prev) => prev.filter((r) => r.id !== recId));
      studioApi.getFeedbackSummary().then((sum) => setFeedbackSummary(sum || null)).catch(() => {});
      showToast(res.message || "تم تحويل التوصية لخطة");
    } catch (err: any) {
      showToast(err?.message || "تعذر التحويل");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleScanMatches = async () => {
    setScanningMatches(true);
    try {
      const res = await studioApi.scanMatches();
      const sum = await studioApi.getFeedbackSummary();
      setFeedbackSummary(sum || null);
      const count = sum?.pending_confirmations?.length ?? res?.matches_found ?? 0;
      showToast(count > 0 ? `تم العثور على ${count} مطابقة للمراجعة` : "لا توجد مطابقات جديدة حالياً");
    } catch (err: any) {
      showToast(err?.message || "تعذر فحص الفيديوهات");
    } finally {
      setScanningMatches(false);
    }
  };

  const handleConfirmMatch = async (recId: number, contentItemId: number) => {
    setActionBusyKey(`match-${recId}`);
    try {
      const res = await studioApi.confirmMatch(recId, contentItemId);
      showToast(res.message || "تم ربط الفيديو المنشور");
      const [sum] = await Promise.all([studioApi.getFeedbackSummary(), loadRecs(recStatus)]);
      setFeedbackSummary(sum || null);
    } catch (err: any) {
      showToast(err?.message || "تعذر تأكيد الربط");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleDismissMatch = async (recId: number) => {
    setActionBusyKey(`dismiss-${recId}`);
    try {
      await studioApi.dismissMatch(recId);
      const sum = await studioApi.getFeedbackSummary();
      setFeedbackSummary(sum || null);
    } catch (err: any) {
      showToast(err?.message || "تعذر الإغلاق");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleAnalyzeChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelInput.trim()) return;
    setLoadingChannel(true);
    setChannelError("");
    setChannelData(null);
    try {
      const data = await studioApi.analyzeChannel(channelInput.trim());
      setChannelData(data);
    } catch (err: any) {
      setChannelError(err?.message || "تعذر تحليل القناة");
    } finally {
      setLoadingChannel(false);
    }
  };

  const handleScoreTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleInput.trim()) return;
    setScoringTitle(true);
    try {
      const data = await studioApi.scoreTitle(titleInput.trim());
      setTitleScoreData(data);
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    } finally {
      setScoringTitle(false);
    }
  };

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    setSummarizing(true);
    setStudyResult(null);
    try {
      const res = await copilotApi.summarizeStudy({
        video_url: videoUrl.trim() || undefined,
        notes: rawNotes.trim() || undefined,
      });
      setStudyResult(res);
    } catch (err: any) {
      showToast(err?.message || "تعذر التلخيص");
    } finally {
      setSummarizing(false);
    }
  };

  const handleScheduleReview = async () => {
    if (!studyResult?.title) return;
    try {
      const res = await copilotApi.scheduleSpacedRepetition(studyResult.title);
      showToast(res.message || "تمت جدولة المراجعة المتباعدة");
    } catch (err: any) {
      showToast(err?.message || "تعذر الجدولة");
    }
  };

  const pendingCount = feedbackSummary?.pending_confirmations?.length || 0;

  const studioTabs: { id: StudioTab; label: string; icon: any; domains: string[]; badge?: number }[] = [
    { id: "research", label: "الأفكار", icon: Sparkles, domains: ["content"] },
    { id: "ledger", label: "السجل", icon: BookmarkCheck, domains: ["content"], badge: pendingCount },
    { id: "channel", label: "فحص قناة", icon: Video, domains: ["content"] },
    { id: "scorer", label: "العناوين", icon: BarChart2, domains: ["content"] },
    { id: "study", label: "المذاكرة", icon: BookOpen, domains: ["study"] },
  ];

  const visibleTabs = domainFilter
    ? studioTabs.filter((t) => t.domains.includes(domainFilter))
    : studioTabs;

  const isIntelView = activeTab === "intelligence";
  const opp = researchData?.opportunity;
  const breakdown = opp?.breakdown;

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar
        title={isIntelView ? "ذكاء القناة" : "الاستوديو الذكي"}
        subtitle={
          isIntelView
            ? "تحليلات OAuth · التوقعات · الجاهزية للبراندات"
            : "بحث الفرص · خطط المحتوى · قياس النتائج"
        }
        action={
          <Link
            href="/account"
            className="h-[34px] px-2.5 rounded-[10px] bg-[#141414] border border-[#2A2A2A] hover:border-[#C4FF00]/60 text-[11px] font-bold text-[#C4FF00] flex items-center gap-1.5 transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>الربط والمفتاح</span>
          </Link>
        }
      />

      <Toast message={toast} />

      <div className="p-4 space-y-4">
        {/* مبدل واحد نظيف بدون تكديس أشرطة */}
        <GrowthWorkspaceNav activeDomain={domainFilter} activeStudioTab={activeTab} />

        {/* شريط التبويبات الفرعية داخل الاستوديو فقط */}
        {!isIntelView && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {visibleTabs.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => switchTab(t.id)}
                    className={`min-h-[38px] px-3 rounded-[10px] text-[12px] font-bold border shrink-0 flex items-center gap-1.5 transition-colors ${
                      active
                        ? "bg-[#1D1D1D] border-[#C4FF00] text-[#C4FF00]"
                        : "bg-[#111111] border-[#242424] text-[#9A9A9A] hover:text-[#FFFFFF]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                    {t.badge && t.badge > 0 ? (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#C4FF00] text-[#050505] text-[11px] font-black font-display flex items-center justify-center">
                        {t.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {domainFilter && (
              <div className="flex items-center justify-between text-[11px] px-1">
                <span className="text-[#9A9A9A] font-semibold">
                  معروض أدوات مجالك فقط لتركيز أعلى
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDomainFilter(null);
                    router.replace(`/goals/studio?tab=${activeTab}`, { scroll: false });
                  }}
                  className="text-[#C4FF00] font-bold hover:underline"
                >
                  عرض الكل
                </button>
              </div>
            )}
          </div>
        )}

        {/* ========================= 1. مركز ذكاء القناة (Phases 6–10) ========================= */}
        {isIntelView && (
          <IntelligenceOverview
            loading={loadingIntel}
            selectedPlatform={selectedIntelPlatform}
            onSelectPlatform={handleSelectIntelPlatform}
            oauthStatus={oauthStatus}
            mpStatus={mpStatus}
            brandFit={brandFit}
            predictions={predictions}
            activeAds={activeAds}
            syncingPlatform={syncingPlatform}
            onSyncPlatform={handleSyncPlatform}
          />
        )}

        {/* ========================= 2. الأفكار والخطط الاستراتيجية ========================= */}
        {activeTab === "research" && (
          <div className="space-y-4">
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => switchTab("ledger")}
                className="w-full vanta-hero-card px-3.5 py-3 flex items-center justify-between gap-2 text-right"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[10px] bg-[#C4FF00]/15 text-[#C4FF00] flex items-center justify-center shrink-0">
                    <Link2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-[#FFFFFF] truncate">
                      عندك <bdi>{pendingCount}</bdi> فيديو بانتظار تأكيد المطابقة
                    </p>
                    <p className="text-[11px] font-semibold text-[#9A9A9A]">
                      اربطهم عشان VANTA يقيس النتيجة الفعلية بعد 7 أيام
                    </p>
                  </div>
                </div>
                <Badge tone="volt">مراجعة</Badge>
              </button>
            )}

            <Card className="space-y-3">
              <SectionHeader
                icon={<Search className="w-4 h-4" />}
                title="ابحث عن فرصة محتوى"
                subtitle="يحسب الطلب والفجوة في العرض ويطلعلك خطط جاهزة بزوايا مختلفة"
              />

              <form onSubmit={(e) => handleResearch(e)} className="space-y-2.5">
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="اكتب موضوع أو مجال (مثال: برمجة، طبخ، عقارات)"
                    className="clean-input w-full h-[46px] pr-3.5 pl-10 text-[13px] font-semibold"
                  />
                  <Search className="w-4 h-4 text-[#C4FF00] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="المنطقة"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="clean-input h-[42px] px-3 text-[12px] font-bold"
                  >
                    <option value="EG">مصر (EG)</option>
                    <option value="SA">السعودية (SA)</option>
                    <option value="AE">الإمارات (AE)</option>
                    <option value="US">أمريكا (US)</option>
                    <option value="GLOBAL">عالمي</option>
                  </select>

                  <select
                    aria-label="الصيغة"
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="clean-input h-[42px] px-3 text-[12px] font-bold"
                  >
                    <option value="all">كل الصيغ</option>
                    <option value="shorts">شورتس / ريلز</option>
                    <option value="long">فيديو طويل</option>
                  </select>
                </div>

                <PrimaryButton type="submit" loading={loadingResearch}>
                  <Sparkles className="w-4 h-4" />
                  <span>حلّل الفرصة وولّد الخطط</span>
                </PrimaryButton>
              </form>

              {!researchData && (
                <div className="pt-1 space-y-1.5">
                  <span className="text-[11px] font-semibold text-[#8A8A8A] block">ابدأ ببحث سريع:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {STARTER_TOPICS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => handleResearch(undefined, topic)}
                        className="min-h-[32px] px-3 rounded-[999px] bg-[#0B0B0B] border border-[#262626] hover:border-[#C4FF00]/60 text-[11px] font-semibold text-[#D6D6D6] transition-colors"
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>

            {researchData && (
              <div className="space-y-4 animate-rise">
                {/* 1. تحليل الفرصة الرباعي (Demand-Gated Opportunity — Phase 4) */}
                {opp && (
                  <section className="vanta-hero-card p-4 space-y-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={opp.demand_gated ? "amber" : "volt"}>
                            {opp.demand_gated ? "محكوم بالطلب" : "فرصة نشطة"}
                          </Badge>
                          <Badge tone="neutral">ثقة {opp.confidence_score}%</Badge>
                          {researchData.filtered_duplicates_count > 0 && (
                            <Badge tone="sky">
                              تم استبعاد {researchData.filtered_duplicates_count} مكرر
                            </Badge>
                          )}
                        </div>
                        <h3 className="text-[15px] font-bold text-[#FFFFFF]">
                          تقييم الفرصة لموضوع «{researchData.keyword}»
                        </h3>
                      </div>

                      <RingGauge
                        value={Number(opp.opportunity_score || 0)}
                        max={99}
                        size={64}
                        strokeWidth={6}
                        color={Number(opp.opportunity_score) >= 68 ? "#C4FF00" : "#F99C00"}
                        label={String(Math.round(Number(opp.opportunity_score || 0)))}
                        sublabel="/ 99"
                      />
                    </div>

                    {researchData.stats && (
                      <div className="grid grid-cols-3 gap-2">
                        <MetricTile
                          label="فيديوهات"
                          value={formatNumber(researchData.stats.videos_analyzed || 0)}
                        />
                        <MetricTile
                          label="متوسط مشاهدة"
                          value={formatNumber(researchData.stats.avg_views || 0)}
                          accent
                        />
                        <MetricTile
                          label="التفاعل"
                          value={
                            researchData.stats.avg_engagement !== undefined
                              ? `${researchData.stats.avg_engagement}%`
                              : "—"
                          }
                        />
                      </div>
                    )}

                    {breakdown && (
                      <div className="space-y-2 pt-0.5">
                        <BarRow
                          label="حجم الطلب والبحث (Demand)"
                          value={Number(breakdown.demand || 0)}
                          color="#C4FF00"
                        />
                        <BarRow
                          label="زخم الفيديوهات الصاعدة (Breakout)"
                          value={Number(breakdown.breakout || 0)}
                          color="#38BDF8"
                        />
                        <BarRow
                          label="فجوة قلة المنافسة (Supply Gap)"
                          value={Number(breakdown.supply_gap || 0)}
                          color="#00BB7F"
                        />
                        <BarRow
                          label="مناسبتها لقناتك (Channel Gap)"
                          value={Number(breakdown.channel_gap || 0)}
                          color="#F99C00"
                        />
                      </div>
                    )}

                    {opp.reasons?.length > 0 && (
                      <ul className="space-y-1 pt-1 border-t border-[#262626] text-[12px] text-[#D8D8D8]">
                        {opp.reasons.map((r: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-2">
                            <span className="text-[#C4FF00] mt-0.5">•</span>
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {/* 2. عمليات بحث الجمهور الآن */}
                {researchData.suggestions?.length > 0 && (
                  <Card className="space-y-2.5">
                    <SectionHeader
                      icon={<TrendingUp className="w-4 h-4" />}
                      title="عمليات بحث الجمهور الآن"
                      subtitle="اضغط على أي عبارة لتحليلها مباشرة"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {researchData.suggestions.map((s: string, i: number) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleResearch(undefined, s)}
                          className="min-h-[34px] text-[12px] font-semibold bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] text-[#FFFFFF] px-3 rounded-[999px] transition-colors"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </Card>
                )}

                {/* 3. خطط المحتوى الاستراتيجية (Strategy Briefs) */}
                {researchData.strategy_briefs?.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-[14px] font-bold text-[#FFFFFF]">
                        خطط المحتوى المقترحة ({researchData.strategy_briefs.length})
                      </h3>
                      <span className="text-[11px] font-semibold text-[#9A9A9A]">
                        مرتّبة بالأعلى أولوية
                      </span>
                    </div>
                    {researchData.strategy_briefs.map((brief: any, idx: number) => (
                      <StrategyBriefCard
                        key={`${brief.angle_tag}-${idx}`}
                        brief={brief}
                        saving={actionBusyKey === `save-${brief.angle_tag}-${brief.primary_title}`}
                        converting={convertingKey === `brief-${idx}`}
                        saved={Boolean(savedTitleKeys[brief.primary_title])}
                        onSave={() => handleSaveBrief(brief)}
                        onConvert={() =>
                          handleConvertIdea(`brief-${idx}`, brief.primary_title, brief.target_format)
                        }
                        onCopyTitle={() => showToast("تم نسخ العنوان")}
                      />
                    ))}
                  </div>
                ) : (
                  researchData.ideas?.length > 0 && (
                    <div className="space-y-3">
                      {researchData.ideas.map((idea: any) => (
                        <article key={idea.id} className="vanta-surface-card p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <Badge tone="volt">{idea.framework}</Badge>
                            <bdi className="text-[12px] font-black text-[#C4FF00] font-display">
                              CTR {idea.ctr_score}/99
                            </bdi>
                          </div>
                          <h4 className="text-[14px] font-bold text-[#FFFFFF]">{idea.title}</h4>
                          <p className="text-[12px] text-[#BDBDBD] bg-[#0B0B0B] border border-[#242424] rounded-[10px] p-3">
                            {idea.hook}
                          </p>
                          <PrimaryButton
                            loading={convertingKey === `idea-${idea.id}`}
                            onClick={() =>
                              handleConvertIdea(`idea-${idea.id}`, idea.title, idea.format)
                            }
                          >
                            <Target className="w-4 h-4 stroke-[2.5]" />
                            <span>حوّلها لهدف في خطتي</span>
                          </PrimaryButton>
                        </article>
                      ))}
                    </div>
                  )
                )}

                {/* 4. الفيديوهات المتفوقة (Outliers) */}
                {researchData.videos?.length > 0 && (
                  <Card className="space-y-3">
                    <SectionHeader
                      icon={<Flame className="w-4 h-4" />}
                      title="فيديوهات متفوقة (Outliers)"
                      subtitle="فيديوهات حققت أضعاف متوسط قناتها في نفس الموضوع"
                    />
                    <div className="space-y-2">
                      {researchData.videos.map((v: any) => (
                        <a
                          key={v.id}
                          href={v.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded-[12px] bg-[#0B0B0B] border border-[#242424] hover:border-[#C4FF00]/60 p-3 space-y-1.5 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-[13px] font-bold text-[#FFFFFF] leading-snug">
                              {v.title}
                            </h4>
                            <Badge tone="volt" className="font-display">
                              {v.outlier_ratio}x
                            </Badge>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-semibold text-[#9A9A9A]">
                            <span className="truncate">{v.channel_title}</span>
                            <span className="flex items-center gap-1 shrink-0 font-display text-[#D8D8D8]">
                              <Eye className="w-3 h-3 text-[#C4FF00]" />
                              <bdi>{formatNumber(v.views)}</bdi>
                              <ExternalLink className="w-3 h-3 text-[#777777] mr-1" />
                            </span>
                          </div>
                        </a>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================= 3. سجل الأفكار والنتائج (Phase 5) ========================= */}
        {activeTab === "ledger" && (
          <RecommendationsLedger
            activeStatus={recStatus}
            onStatusChange={handleRecStatusChange}
            recommendations={recsList}
            feedbackSummary={feedbackSummary}
            busyKey={actionBusyKey}
            scanning={scanningMatches}
            onScanMatches={handleScanMatches}
            onConfirmMatch={handleConfirmMatch}
            onDismissMatch={handleDismissMatch}
            onConvertRec={handleConvertSavedRec}
            onRejectRec={handleRejectRec}
          />
        )}

        {/* ========================= 4. فاحص القنوات ========================= */}
        {activeTab === "channel" && (
          <div className="space-y-4">
            <Card className="space-y-3">
              <SectionHeader
                icon={<Video className="w-4 h-4" />}
                title="افحص أي قناة يوتيوب"
                subtitle="اسحب أرقام المشتركين ومتوسط آخر 10 فيديوهات بدون تخمين"
              />
              <form onSubmit={handleAnalyzeChannel} className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  placeholder="@handle أو رابط القناة"
                  className="clean-input w-full h-[46px] px-3.5 text-[13px] font-semibold"
                  dir="ltr"
                />
                <PrimaryButton type="submit" loading={loadingChannel}>
                  <Video className="w-4 h-4" />
                  <span>اسحب أرقام القناة</span>
                </PrimaryButton>
              </form>
            </Card>

            {channelError && (
              <div className="rounded-[12px] bg-[#FF2357]/12 border border-[#FF2357]/35 text-[#FB7185] p-3 text-[12px] font-bold text-center">
                {channelError}
              </div>
            )}

            {channelData ? (
              <div className="space-y-3 animate-rise">
                <section className="vanta-hero-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-[#FFFFFF] truncate">
                      {channelData.channel?.title || channelInput}
                    </h3>
                    <Badge tone="volt">تحليل عام</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <MetricTile
                      label="المشتركين"
                      value={
                        channelData.channel?.subscribers !== null &&
                        channelData.channel?.subscribers !== undefined
                          ? formatNumber(channelData.channel.subscribers)
                          : "—"
                      }
                    />
                    <MetricTile
                      label="متوسط آخر 10"
                      value={formatNumber(channelData.channel?.avg_recent_views ?? 0)}
                      accent
                    />
                    <MetricTile
                      label="الفيديوهات"
                      value={formatNumber(channelData.channel?.video_count ?? 0)}
                    />
                  </div>
                </section>

                <div className="space-y-2">
                  {channelData.videos?.map((v: any) => (
                    <a
                      key={v.id}
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block vanta-surface-card hover:border-[#C4FF00]/60 p-3.5 space-y-1.5 transition-colors"
                    >
                      <h5 className="text-[13px] font-bold text-[#FFFFFF] leading-snug">{v.title}</h5>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#9A9A9A]">
                        <span>{v.published_at}</span>
                        <span className="text-[#C4FF00] flex items-center gap-1 font-display">
                          <Eye className="w-3.5 h-3.5" />
                          <bdi>{formatNumber(v.views)}</bdi>
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            ) : (
              !channelError && (
                <EmptyState
                  icon={<Video className="w-8 h-8" />}
                  title="حلّل قناتك أو أي منافس"
                  description="اكتب اسم القناة بصيغة @handle لمشاهدة الأرقام وأحدث الفيديوهات فوراً."
                />
              )
            )}
          </div>
        )}

        {/* ========================= 5. مقيّم العناوين ========================= */}
        {activeTab === "scorer" && (
          <div className="space-y-4">
            <Card className="space-y-3">
              <SectionHeader
                icon={<BarChart2 className="w-4 h-4" />}
                title="مقيّم قوة العنوان (CTR)"
                subtitle="اختبر عنوان الفيديو قبل النشر وشوف نقط القوة والضعف"
              />
              <form onSubmit={handleScoreTitle} className="space-y-2.5">
                <input
                  type="text"
                  required
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="اكتب عنوان الفيديو هنا..."
                  className="clean-input w-full h-[46px] px-3.5 text-[13px] font-semibold"
                />
                <PrimaryButton type="submit" loading={scoringTitle}>
                  <BarChart2 className="w-4 h-4" />
                  <span>قيّم العنوان الآن</span>
                </PrimaryButton>
              </form>
            </Card>

            {titleScoreData && (
              <section className="vanta-hero-card p-5 space-y-4 animate-rise">
                <div className="flex flex-col items-center gap-2 text-center">
                  <RingGauge
                    value={Number(titleScoreData.score || 0)}
                    max={99}
                    size={96}
                    strokeWidth={8}
                    color={
                      Number(titleScoreData.score) >= 75
                        ? "#C4FF00"
                        : Number(titleScoreData.score) >= 50
                          ? "#F99C00"
                          : "#FF2357"
                    }
                    label={String(titleScoreData.score)}
                    sublabel="/ 99"
                  />
                  <Badge
                    tone={
                      Number(titleScoreData.score) >= 75
                        ? "volt"
                        : Number(titleScoreData.score) >= 50
                          ? "amber"
                          : "rose"
                    }
                  >
                    {Number(titleScoreData.score) >= 75
                      ? "عنوان قوي وجاهز للنشر"
                      : Number(titleScoreData.score) >= 50
                        ? "جيد — يمكن تقويته"
                        : "محتاج إعادة صياغة أقوى"}
                  </Badge>
                </div>

                {titleScoreData.reasons?.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#262626]">
                    {titleScoreData.reasons.map((r: string, i: number) => (
                      <div
                        key={i}
                        className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2 flex items-start gap-2 text-[12px] font-semibold text-[#EDEDED]"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#C4FF00] shrink-0 mt-0.5" />
                        <span>{r}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ========================= 6. ملخص المذاكرة والكورسات ========================= */}
        {activeTab === "study" && (
          <div className="space-y-4">
            <Card className="space-y-3">
              <SectionHeader
                icon={<BookOpen className="w-4 h-4" />}
                title="ملخص الدروس والمراجعة المتباعدة"
                subtitle="استخرج أهم النقاط وجدول مراجعة (3 / 7 / 21 يوم) في خطتك"
              />
              <form onSubmit={handleSummarize} className="space-y-2.5">
                <input
                  type="text"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="رابط فيديو الكورس على YouTube..."
                  className="clean-input w-full h-[46px] px-3.5 text-[13px] font-semibold"
                  dir="ltr"
                />
                <textarea
                  rows={4}
                  value={rawNotes}
                  onChange={(e) => setRawNotes(e.target.value)}
                  placeholder="أو الصق ملاحظات الدرس لاستخراج أهم النقاط..."
                  className="clean-input w-full p-3.5 text-[13px] font-medium"
                />
                <PrimaryButton type="submit" loading={summarizing}>
                  <BookOpen className="w-4 h-4" />
                  <span>لخّص الدرس الآن</span>
                </PrimaryButton>
              </form>
            </Card>

            {studyResult && (
              <section className="vanta-hero-card p-4 space-y-3.5 animate-rise">
                <h3 className="text-[15px] font-bold text-[#FFFFFF]">{studyResult.title}</h3>

                {studyResult.chapters?.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[#262626]">
                    <span className="text-[12px] font-bold text-[#C4FF00] block">فصول الفيديو</span>
                    {studyResult.chapters.map((ch: any, idx: number) => (
                      <div
                        key={idx}
                        className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2 text-[12px] flex items-center gap-2.5 text-[#E5E5E5]"
                      >
                        <bdi className="text-[#C4FF00] font-display font-bold shrink-0">
                          {ch.time}
                        </bdi>
                        <span>{ch.title}</span>
                      </div>
                    ))}
                  </div>
                )}

                {studyResult.key_points?.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[#262626]">
                    <span className="text-[12px] font-bold text-[#C4FF00] block">أهم النقاط</span>
                    {studyResult.key_points.map((pt: string, idx: number) => (
                      <div
                        key={idx}
                        className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] p-2.5 text-[12px] text-[#FFFFFF] flex items-start gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#C4FF00] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </div>
                    ))}
                  </div>
                )}

                <PrimaryButton onClick={handleScheduleReview}>
                  <CalendarClock className="w-4 h-4" />
                  <span>جدول مراجعة (3، 7، 21 يوم) في مهامي</span>
                </PrimaryButton>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SmartToolsHubPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050505] text-[#FFFFFF] flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
        </div>
      }
    >
      <StudioHubContent />
    </Suspense>
  );
}
