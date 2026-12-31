"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  activeAdsApi,
  brandFitApi,
  getUser,
  multiPlatformApi,
  predictiveApi,
  studioApi,
  youtubeOAuthApi,
} from "@/lib/api";
import { AppBar, Toast } from "@/components/ui";
import {
  IntelligenceOverview,
  type IntelPlatform,
} from "@/components/vanta/intelligence/IntelligenceOverview";
import { PipelineStepper, type ChannelTab } from "@/components/vanta/channel/PipelineStepper";
import { IdeasTab } from "@/components/vanta/channel/IdeasTab";
import { CheckerTab } from "@/components/vanta/channel/CheckerTab";
import { GrowthTab } from "@/components/vanta/channel/GrowthTab";
import { ArrowLeft } from "lucide-react";

function ChannelHubContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activeTab, setActiveTab] = useState<ChannelTab>("performance");
  const [checkerMode, setCheckerMode] = useState<"title" | "channel">("title");
  const [initialCompetitor, setInitialCompetitor] = useState("");
  const [defaultShowLedger, setDefaultShowLedger] = useState(false);
  const [goalCreatedNotice, setGoalCreatedNotice] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const lastAutoQueryRef = useRef<string>("");

  // بيانات الأداء
  const [loadingIntel, setLoadingIntel] = useState(true);
  const [selectedPlatform, setSelectedPlatform] = useState<IntelPlatform>("all");
  const [oauthStatus, setOauthStatus] = useState<any>(null);
  const [mpStatus, setMpStatus] = useState<any>(null);
  const [brandFit, setBrandFit] = useState<any>(null);
  const [predictions, setPredictions] = useState<any>(null);
  const [activeAds, setActiveAds] = useState<any>(null);
  const [syncingPlatform, setSyncingPlatform] = useState<string | null>(null);

  // بيانات الأفكار والسجل
  const [keyword, setKeyword] = useState("");
  const [region, setRegion] = useState("EG");
  const [format, setFormat] = useState("all");
  const [loadingResearch, setLoadingResearch] = useState(false);
  const [researchData, setResearchData] = useState<any>(null);
  const [convertingKey, setConvertingKey] = useState<string | null>(null);
  const [savedTitleKeys, setSavedTitleKeys] = useState<Record<string, boolean>>({});
  const [recStatus, setRecStatus] = useState("saved");
  const [recsList, setRecsList] = useState<any[]>([]);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [scanningMatches, setScanningMatches] = useState(false);
  const [feedbackSummary, setFeedbackSummary] = useState<any>(null);

  // بيانات التجهيز والفحص
  const [titleInput, setTitleInput] = useState("");
  const [titleScoreData, setTitleScoreData] = useState<any>(null);
  const [scoringTitle, setScoringTitle] = useState(false);
  const [channelInput, setChannelInput] = useState("");
  const [loadingChannel, setLoadingChannel] = useState(false);
  const [channelData, setChannelData] = useState<any>(null);
  const [channelError, setChannelError] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  }, []);

  const runResearch = useCallback(
    async (q: string, reg = region, fmt = format) => {
      const clean = q.trim();
      if (!clean) return;
      setKeyword(clean);
      setLoadingResearch(true);
      try {
        const data = await studioApi.research({ keyword: clean, region: reg, format: fmt });
        setResearchData(data);
      } catch (err: any) {
        showToast(err?.message || "تعذر البحث دلوقتي");
      } finally {
        setLoadingResearch(false);
      }
    },
    [region, format, showToast]
  );

  const runScoreTitle = useCallback(
    async (rawTitle: string) => {
      const clean = rawTitle.trim();
      if (!clean) return;
      setTitleInput(clean);
      setScoringTitle(true);
      try {
        const data = await studioApi.scoreTitle(clean);
        setTitleScoreData(data);
        if (typeof window !== "undefined") {
          localStorage.setItem("vanta_checked_title", "1");
        }
      } catch (err: any) {
        showToast(err?.message || "تعذر التقييم");
      } finally {
        setScoringTitle(false);
      }
    },
    [showToast]
  );

  // استقبال حلقات الوصل من روابط الصفحات (q / title / mode / competitor)
  useEffect(() => {
    const t = searchParams.get("tab");
    const qParam = searchParams.get("q");
    const titleParam = searchParams.get("title");
    const modeParam = searchParams.get("mode");
    const compParam = searchParams.get("competitor");

    if (t === "ideas" || t === "research" || t === "ledger") {
      setActiveTab("ideas");
      if (t === "ledger") setDefaultShowLedger(true);
      if (qParam && lastAutoQueryRef.current !== `q:${qParam}`) {
        lastAutoQueryRef.current = `q:${qParam}`;
        runResearch(qParam);
      }
    } else if (t === "checker" || t === "channel" || t === "scorer") {
      setActiveTab("checker");
      if (modeParam === "channel" || t === "channel") setCheckerMode("channel");
      else setCheckerMode("title");
      if (titleParam && lastAutoQueryRef.current !== `title:${titleParam}`) {
        lastAutoQueryRef.current = `title:${titleParam}`;
        setCheckerMode("title");
        runScoreTitle(titleParam);
      }
    } else if (t === "growth" || t === "copilot") {
      setActiveTab("growth");
      if (compParam) setInitialCompetitor(compParam);
    } else {
      setActiveTab("performance");
    }
  }, [searchParams, runResearch, runScoreTitle]);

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
    studioApi.getFeedbackSummary().then((s) => setFeedbackSummary(s || null)).catch(() => {});
  }, [router, loadIntelligence, loadRecs]);

  const switchTab = (tab: ChannelTab) => {
    setActiveTab(tab);
    setGoalCreatedNotice(null);
    router.replace(tab === "performance" ? "/channel" : `/channel?tab=${tab}`, { scroll: false });
  };

  const handleSelectPlatform = async (plat: IntelPlatform) => {
    setSelectedPlatform(plat);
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
        showToast(res?.message || "تم تحديث أرقام يوتيوب");
      } else {
        const res = await multiPlatformApi.syncNow(platform, connectionId);
        const count = res?.data?.items_synced;
        showToast(count !== undefined ? `تم تحديث ${count} منشور` : "تم تحديث البيانات");
      }
      await loadIntelligence(selectedPlatform);
    } catch (err: any) {
      showToast(err?.message || "تعذر التحديث دلوقتي");
    } finally {
      setSyncingPlatform(null);
    }
  };

  const handleResearch = async (e?: React.FormEvent, overrideKeyword?: string) => {
    if (e) e.preventDefault();
    await runResearch(overrideKeyword ?? keyword);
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
      if (recStatus === "saved" && res.data) setRecsList((prev) => [res.data, ...prev]);
      showToast("اتحفظت الفكرة في مسوداتك");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ الفكرة");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleConvertIdea = async (keyId: string, title: string, fmt?: string) => {
    setConvertingKey(keyId);
    try {
      await studioApi.convertToGoal({
        title,
        format: fmt === "shorts" || fmt === "short" ? "shorts" : "long",
      });
      setGoalCreatedNotice(title);
      showToast("اتحولت لخطة في أهدافك");
    } catch (err: any) {
      showToast(err?.message || "تعذر التحويل لخطة");
    } finally {
      setConvertingKey(null);
    }
  };

  const handleSaveTitleAsIdea = async (title: string, score?: number) => {
    const clean = title.trim();
    if (!clean) return;
    try {
      const res = await studioApi.saveRecommendation({
        platform: "youtube",
        target_format: "long",
        topic_label: clean.split(" ").slice(0, 3).join(" "),
        edited_title: clean,
        opportunity_score: score,
      });
      if (recStatus === "saved" && res.data) setRecsList((prev) => [res.data, ...prev]);
      showToast("اتحفظ العنوان كفكرة جاهزة في خط الإنتاج");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ العنوان");
    }
  };

  const handleRecStatusChange = (status: string) => {
    setRecStatus(status);
    loadRecs(status);
  };

  const handleScanMatches = async () => {
    setScanningMatches(true);
    try {
      const res = await studioApi.scanMatches();
      const sum = await studioApi.getFeedbackSummary();
      setFeedbackSummary(sum || null);
      const count = sum?.pending_confirmations?.length ?? res?.matches_found ?? 0;
      showToast(count > 0 ? `لقينا ${count} فيديو للمراجعة` : "مفيش فيديوهات جديدة للمطابقة");
    } catch (err: any) {
      showToast(err?.message || "تعذر الفحص");
    } finally {
      setScanningMatches(false);
    }
  };

  const handleConfirmMatch = async (recId: number, contentItemId: number) => {
    setActionBusyKey(`match-${recId}`);
    try {
      await studioApi.confirmMatch(recId, contentItemId);
      const [sum] = await Promise.all([studioApi.getFeedbackSummary(), loadRecs(recStatus)]);
      setFeedbackSummary(sum || null);
      showToast("تم تأكيد الفيديو — هنقيس نتيجته بعد 7 أيام");
    } catch (err: any) {
      showToast(err?.message || "تعذر التأكيد");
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
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleConvertSavedRec = async (recId: number) => {
    setActionBusyKey(`goal-${recId}`);
    try {
      await studioApi.convertRecommendationToGoal(recId);
      setRecsList((prev) => prev.filter((r) => r.id !== recId));
      studioApi.getFeedbackSummary().then((s) => setFeedbackSummary(s || null)).catch(() => {});
      setGoalCreatedNotice("توصية محفوظة");
      showToast("اتحولت لخطة في أهدافك");
    } catch (err: any) {
      showToast(err?.message || "تعذر التحويل");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleRejectRec = async (recId: number, reason: string) => {
    setActionBusyKey(`rej-${recId}`);
    try {
      await studioApi.rejectRecommendation(recId, reason);
      setRecsList((prev) => prev.filter((r) => r.id !== recId));
      studioApi.getFeedbackSummary().then((s) => setFeedbackSummary(s || null)).catch(() => {});
      showToast("تم التجاهل وتحديث اقتراحاتك");
    } catch (err: any) {
      showToast(err?.message || "تعذر التجاهل");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleScoreTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    await runScoreTitle(titleInput);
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
      setChannelError(err?.message || "تعذر سحب بيانات القناة");
    } finally {
      setLoadingChannel(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar
        title={activeTab === "ideas" || activeTab === "checker" ? "الفيديوهات" : "قناتي"}
        subtitle="خطوة بخطوة: أداء ← فكرة ← تجهيز ← نمو"
      />
      <Toast message={toast} />

      <div className="px-4 pt-3 space-y-3.5">
        <PipelineStepper activeTab={activeTab} onSelect={switchTab} />

        {/* حلقة وصل فورية بعد تحويل فكرة لخطة */}
        {goalCreatedNotice && (
          <Link
            href="/plan"
            className="vanta-bento-tile bg-[#C4FF00] text-[#050505] px-4 py-3 flex items-center justify-between gap-3"
          >
            <span className="text-[14px] font-bold truncate">
              اتجهزت الخطة! افتحها دلوقتي في أهدافي
            </span>
            <ArrowLeft className="w-5 h-5 shrink-0" />
          </Link>
        )}

        {activeTab === "performance" && (
          <IntelligenceOverview
            loading={loadingIntel}
            selectedPlatform={selectedPlatform}
            onSelectPlatform={handleSelectPlatform}
            oauthStatus={oauthStatus}
            mpStatus={mpStatus}
            brandFit={brandFit}
            predictions={predictions}
            activeAds={activeAds}
            syncingPlatform={syncingPlatform}
            onSyncPlatform={handleSyncPlatform}
          />
        )}

        {activeTab === "ideas" && (
          <IdeasTab
            keyword={keyword}
            onKeywordChange={setKeyword}
            region={region}
            onRegionChange={setRegion}
            format={format}
            onFormatChange={setFormat}
            loadingResearch={loadingResearch}
            researchData={researchData}
            onResearch={handleResearch}
            convertingKey={convertingKey}
            actionBusyKey={actionBusyKey}
            savedTitleKeys={savedTitleKeys}
            onSaveBrief={handleSaveBrief}
            onConvertIdea={handleConvertIdea}
            onTestTitle={(title) => {
              setActiveTab("checker");
              setCheckerMode("title");
              runScoreTitle(title);
            }}
            onToast={showToast}
            recStatus={recStatus}
            onRecStatusChange={handleRecStatusChange}
            recsList={recsList}
            feedbackSummary={feedbackSummary}
            scanningMatches={scanningMatches}
            onScanMatches={handleScanMatches}
            onConfirmMatch={handleConfirmMatch}
            onDismissMatch={handleDismissMatch}
            onConvertSavedRec={handleConvertSavedRec}
            onRejectRec={handleRejectRec}
            defaultShowLedger={defaultShowLedger}
          />
        )}

        {activeTab === "checker" && (
          <CheckerTab
            initialMode={checkerMode}
            titleInput={titleInput}
            onTitleInputChange={setTitleInput}
            titleScoreData={titleScoreData}
            scoringTitle={scoringTitle}
            onScoreTitle={handleScoreTitle}
            onSaveTitleAsIdea={handleSaveTitleAsIdea}
            onConvertTitle={(title) => handleConvertIdea("checker-title", title, "long")}
            channelInput={channelInput}
            onChannelInputChange={setChannelInput}
            loadingChannel={loadingChannel}
            channelData={channelData}
            channelError={channelError}
            onAnalyzeChannel={handleAnalyzeChannel}
            onWatchCompetitor={(handle) => {
              setInitialCompetitor(handle);
              switchTab("growth");
            }}
          />
        )}

        {activeTab === "growth" && (
          <GrowthTab onToast={showToast} initialCompetitor={initialCompetitor} />
        )}
      </div>
    </div>
  );
}

export default function ChannelPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050505] flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
        </div>
      }
    >
      <ChannelHubContent />
    </Suspense>
  );
}
