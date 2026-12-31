"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getUser, studioApi, copilotApi, youtubeOAuthApi, multiPlatformApi, brandFitApi, predictiveApi, activeAdsApi } from "@/lib/api";
import GoalsSubNav from "@/components/GoalsSubNav";
import GrowthWorkspaceNav from "@/components/GrowthWorkspaceNav";
import {
  Search,
  Sparkles,
  TrendingUp,
  Video,
  Target,
  Flame,
  Eye,
  BarChart2,
  CheckCircle2,
  KeyRound,
  BookOpen,
  CalendarClock,
} from "lucide-react";

export default function SmartToolsHubPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"research" | "channel" | "scorer" | "study">("research");
  const [domainFilter, setDomainFilter] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  // 1. بحث الأفكار والترند
  const [keyword, setKeyword] = useState("");
  const [region, setRegion] = useState("EG");
  const [format, setFormat] = useState("all");
  const [loadingResearch, setLoadingResearch] = useState(false);
  const [researchData, setResearchData] = useState<any>(null);
  const [convertingId, setConvertingId] = useState<number | null>(null);
  const [savedRecs, setSavedRecs] = useState<any[]>([]);
  const [actionBusyKey, setActionBusyKey] = useState<string | null>(null);
  const [feedbackSummary, setFeedbackSummary] = useState<any>(null);
  const [rejectReasonById, setRejectReasonById] = useState<Record<number, string>>({});
  const [oauthAnalytics, setOauthAnalytics] = useState<any>(null);
  const [crossPlatformProfile, setCrossPlatformProfile] = useState<any>(null);
  const [brandFit, setBrandFit] = useState<any>(null);
  const [predictions, setPredictions] = useState<any>(null);
  const [activeAds, setActiveAds] = useState<any>(null);

  // 2. فاحص القنوات
  const [channelInput, setChannelInput] = useState("");
  const [loadingChannel, setLoadingChannel] = useState(false);
  const [channelData, setChannelData] = useState<any>(null);
  const [channelError, setChannelError] = useState("");

  // 3. مقيّم العناوين
  const [titleInput, setTitleInput] = useState("");
  const [titleScoreData, setTitleScoreData] = useState<any>(null);

  // 4. ملخص المذاكرة والكورسات
  const [videoUrl, setVideoUrl] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [studyResult, setStudyResult] = useState<any>(null);

  useEffect(() => {
    if (!getUser()) {
      router.push("/auth/login");
      return;
    }
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      const dom = params.get("domain");
      if (tab === "research" || tab === "channel" || tab === "scorer" || tab === "study") {
        setActiveTab(tab);
      }
      if (dom) setDomainFilter(dom);
    }
    studioApi.getRecommendations("saved").then((list) => setSavedRecs(list || [])).catch(() => {});
    studioApi.getFeedbackSummary().then((sum) => setFeedbackSummary(sum || null)).catch(() => {});
    youtubeOAuthApi.getStatus().then((st) => setOauthAnalytics(st || null)).catch(() => {});
    multiPlatformApi.getStatus().then((st) => setCrossPlatformProfile(st?.profile || null)).catch(() => {});
    brandFitApi.evaluate().then((bf) => setBrandFit(bf || null)).catch(() => {});
    predictiveApi.get("youtube").then((pr) => setPredictions(pr || null)).catch(() => {});
    activeAdsApi.list().then((ads) => setActiveAds(ads || null)).catch(() => {});
  }, [router]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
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

  const handleConvertIdea = async (idea: any) => {
    setConvertingId(idea.id);
    try {
      const res = await studioApi.convertToGoal({
        title: idea.title,
        format: idea.format === "shorts" ? "shorts" : "long",
      });
      showToast(res.message || "تم تحويل الفكرة لهدف في أهدافي! 🎯");
    } catch (err: any) {
      showToast(err?.message || "تعذر إنشاء الهدف");
    } finally {
      setConvertingId(null);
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
      if (res.data) {
        setSavedRecs((prev) => [res.data, ...prev]);
      }
      showToast(res.message || "تم حفظ التوصية ⭐");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ التوصية");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleRejectSaved = async (recId: number) => {
    setActionBusyKey(`rej-${recId}`);
    try {
      const reason = rejectReasonById[recId] || "not_my_style";
      const res = await studioApi.rejectRecommendation(recId, reason);
      setSavedRecs((prev) => prev.filter((r) => r.id !== recId));
      studioApi.getFeedbackSummary().then((sum) => setFeedbackSummary(sum || null)).catch(() => {});
      showToast(res.message || "تم تجاهل التوصية");
    } catch (err: any) {
      showToast(err?.message || "تعذر التجاهل");
    } finally {
      setActionBusyKey(null);
    }
  };

  const handleConfirmMatch = async (recId: number, contentItemId: number) => {
    setActionBusyKey(`match-${recId}`);
    try {
      const res = await studioApi.confirmMatch(recId, contentItemId);
      showToast(res.message || "تم ربط الفيديو المنشور ✅");
      const sum = await studioApi.getFeedbackSummary();
      setFeedbackSummary(sum || null);
      setSavedRecs((prev) => prev.filter((r) => r.id !== recId));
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

  const handleConvertSavedRec = async (recId: number) => {
    setActionBusyKey(`goal-${recId}`);
    try {
      const res = await studioApi.convertRecommendationToGoal(recId);
      setSavedRecs((prev) => prev.filter((r) => r.id !== recId));
      showToast(res.message || "تم تحويل التوصية لخطة 🎯");
    } catch (err: any) {
      showToast(err?.message || "تعذر التحويل");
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
    try {
      const data = await studioApi.scoreTitle(titleInput.trim());
      setTitleScoreData(data);
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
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
      showToast(res.message || "تمت جدولة المراجعة المتباعدة 📚");
    } catch (err: any) {
      showToast(err?.message || "تعذر الجدولة");
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-5 space-y-4 select-none">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-[0_0_20px_rgba(196,255,0,0.4)]">
          {toast}
        </div>
      )}

      {/* الهيدر */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black mt-0.5">أدوات التخصص الذكية 🛠️</h1>
        </div>

        <Link
          href="/account"
          className="px-3 py-2 rounded-2xl bg-[#141414] border border-[#2A2A2A] text-[10px] font-bold text-[#C4FF00] flex items-center gap-1 hover:border-[#C4FF00]"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>مفتاح API</span>
        </Link>
      </div>

      {/* شريط التنقل الموحد + مبدل مساحة النمو والأدوات */}
      <GoalsSubNav />
      <GrowthWorkspaceNav activeDomain={domainFilter} />

      {/* التبويبات المفلترة حسب المجال */}
      {(() => {
        const allTabs = [
          { id: "research", label: "الأفكار ⚡", domains: ["content"] },
          { id: "channel", label: "القنوات 📊", domains: ["content"] },
          { id: "scorer", label: "العناوين 🎯", domains: ["content"] },
          { id: "study", label: "مذاكرة 📚", domains: ["study"] },
        ];
        const visibleTabs = domainFilter
          ? allTabs.filter((t) => t.domains.includes(domainFilter))
          : allTabs;
        const gridCols = visibleTabs.length === 1 ? "grid-cols-1" : visibleTabs.length === 3 ? "grid-cols-3" : "grid-cols-4";
        return (
          <div className="space-y-2">
            <div className={`grid ${gridCols} gap-1 bg-[#141414] p-1.5 rounded-2xl border border-[#2A2A2A]`}>
              {visibleTabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id as any)}
                  className={`py-2 rounded-xl text-[11px] font-black transition-all ${
                    activeTab === t.id ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A] hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {domainFilter && (
              <div className="flex items-center justify-between text-[11px] px-1">
                <span className="text-[#9A9A9A] font-bold">
                  معروض أدوات مجالك فقط لتركيز أعلى
                </span>
                <button
                  onClick={() => setDomainFilter(null)}
                  className="text-[#C4FF00] font-black hover:underline"
                >
                  عرض كل الأدوات
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* 1. بحث الأفكار */}
      {activeTab === "research" && (
        <div className="space-y-4">
          <form onSubmit={(e) => handleResearch(e)} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <div className="relative">
              <input
                type="text"
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="اكتب مجالك (مثال: برمجة، طبخ، عقارات)"
                className="clean-input w-full px-4 py-3 pl-11 text-sm font-bold"
              />
              <Search className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select value={region} onChange={(e) => setRegion(e.target.value)} className="clean-input px-3 py-2.5 text-xs font-bold">
                <option value="EG">🇪🇬 مصر</option>
                <option value="SA">🇸🇦 السعودية</option>
                <option value="AE">🇦🇪 الإمارات</option>
                <option value="US">🇺🇸 أمريكا</option>
                <option value="GLOBAL">🌍 عالمي</option>
              </select>

              <select value={format} onChange={(e) => setFormat(e.target.value)} className="clean-input px-3 py-2.5 text-xs font-bold">
                <option value="all">كل الصيغ</option>
                <option value="shorts">شورتس / ريلز</option>
                <option value="long">فيديو طويل</option>
              </select>
            </div>

            <button type="submit" disabled={loadingResearch} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>{loadingResearch ? "جاري البحث والتحليل..." : "ولّد أفكار من الترند ⚡"}</span>
            </button>
          </form>

          {/* تأكيد الفيديوهات المنشورة + ملخص التفضيلات مقابل النتائج الفعلية (Phase 5) */}
          {feedbackSummary?.pending_confirmations?.length > 0 && (
            <div className="bg-[#141414] border border-[#C4FF00]/45 rounded-3xl p-4 space-y-2.5">
              <h3 className="text-xs font-black text-[#C4FF00]">هل ده الفيديو المنشور من التوصية؟</h3>
              <div className="space-y-2">
                {feedbackSummary.pending_confirmations.map((rec: any) => {
                  const cand = rec.candidate_match_ids_json?.[0];
                  if (!cand) return null;
                  return (
                    <div key={rec.id} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 space-y-2">
                      <p className="text-[11px] text-[#9A9A9A]">
                        التوصية: <span className="text-white font-bold">{rec.edited_title || rec.topic_label}</span>
                      </p>
                      <p className="text-xs font-black text-white">🎬 {cand.title}</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleConfirmMatch(rec.id, cand.content_item_id)}
                          disabled={actionBusyKey === `match-${rec.id}`}
                          className="flex-1 py-1.5 rounded-xl bg-[#C4FF00] text-[#050505] text-[11px] font-black"
                        >
                          نعم، ده الفيديو ✅
                        </button>
                        <button
                          onClick={() => handleDismissMatch(rec.id)}
                          disabled={actionBusyKey === `dismiss-${rec.id}`}
                          className="px-3 py-1.5 rounded-xl bg-[#141414] border border-[#2A2A2A] text-[#9A9A9A] text-[11px] font-bold"
                        >
                          لأ، مش هو
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {feedbackSummary && (feedbackSummary.preferences?.total_decisions > 0 || feedbackSummary.audience_outcomes?.evaluated_count > 0) && (
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 space-y-1">
                <span className="text-[10px] font-bold text-[#9A9A9A] block">تفضيلاتك (قبول/رفض)</span>
                <span className="text-sm font-black text-white font-display">
                  {feedbackSummary.preferences.acceptance_rate !== null
                    ? `${Math.round(feedbackSummary.preferences.acceptance_rate * 100)}% قبول`
                    : "—"}
                </span>
              </div>
              <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 space-y-1">
                <span className="text-[10px] font-bold text-[#9A9A9A] block">النتائج الفعلية (7 أيام)</span>
                <span className="text-sm font-black text-[#C4FF00] font-display">
                  {feedbackSummary.audience_outcomes.evaluated_count > 0
                    ? `Z=${feedbackSummary.audience_outcomes.avg_actual_z_log_7d} (${feedbackSummary.audience_outcomes.evaluated_count})`
                    : "بانتظار النشر"}
                </span>
              </div>
            </div>
          )}

          {savedRecs.length > 0 && (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
              <h3 className="text-xs font-black text-white">سجل التوصيات المحفوظة ({savedRecs.length})</h3>
              <div className="space-y-2">
                {savedRecs.slice(0, 6).map((rec: any) => (
                  <div key={rec.id} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">
                        {rec.edited_title || rec.title_candidates_json?.[0]?.title || rec.topic_label}
                      </span>
                      {rec.opportunity_score !== null && (
                        <span className="text-[10px] font-black text-[#C4FF00] font-display shrink-0">
                          {rec.opportunity_score}/99
                        </span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleConvertSavedRec(rec.id)}
                        disabled={actionBusyKey === `goal-${rec.id}`}
                        className="flex-1 py-1.5 rounded-xl bg-[#C4FF00] text-[#050505] text-[11px] font-black"
                      >
                        حوّل لخطة 🎯
                      </button>
                      <select
                        value={rejectReasonById[rec.id] || "not_my_style"}
                        onChange={(e) => setRejectReasonById((prev) => ({ ...prev, [rec.id]: e.target.value }))}
                        className="bg-[#141414] border border-[#2A2A2A] rounded-xl px-2 py-1 text-[10px] text-[#9A9A9A]"
                      >
                        <option value="not_my_style">مش أسلوبي</option>
                        <option value="already_covered">غطيته قبل كده</option>
                        <option value="low_timing_fit">توقيت غير مناسب</option>
                        <option value="too_difficult">صعب حالياً</option>
                      </select>
                      <button
                        onClick={() => handleRejectSaved(rec.id)}
                        disabled={actionBusyKey === `rej-${rec.id}`}
                        className="px-3 py-1.5 rounded-xl bg-[#141414] border border-[#2A2A2A] text-[#9A9A9A] hover:text-white text-[11px] font-bold"
                      >
                        تجاهل
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {researchData && (
            <div className="space-y-4">
              {researchData.suggestions?.length > 0 && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#C4FF00]" />
                    <span>عمليات بحث الجمهور الآن</span>
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {researchData.suggestions.map((s: string, i: number) => (
                      <button
                        key={i}
                        onClick={() => handleResearch(undefined, s)}
                        className="text-[11px] font-bold bg-[#0B0B0B] border border-[#2E2E2E] hover:border-[#C4FF00] text-white px-3 py-1.5 rounded-full"
                      >
                        🔍 {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 0. تحليل الفرصة والخطط الإستراتيجية (Phase 4) */}
              {researchData.opportunity && (
                <div className="bg-[#141414] border border-[#C4FF00]/35 rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-white">تقييم الفرصة الخوارزمي</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black bg-[#C4FF00] text-[#050505] px-2.5 py-0.5 rounded-full font-display">
                        {researchData.opportunity.opportunity_score}/99
                      </span>
                      <span className="text-[10px] font-bold bg-[#0B0B0B] border border-[#2A2A2A] text-[#9A9A9A] px-2 py-0.5 rounded-full">
                        ثقة {researchData.opportunity.confidence_score}%
                      </span>
                    </div>
                  </div>
                  {researchData.opportunity.reasons?.length > 0 && (
                    <ul className="space-y-1 text-[11px] text-[#E0E0E0]">
                      {researchData.opportunity.reasons.map((r: string, idx: number) => (
                        <li key={idx}>• {r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {researchData.strategy_briefs?.length > 0 ? (
                <div className="space-y-3">
                  {researchData.strategy_briefs.map((brief: any, idx: number) => (
                    <div key={idx} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] font-black bg-[#C4FF00]/15 text-[#C4FF00] border border-[#C4FF00]/30 px-2.5 py-1 rounded-full">
                            {brief.angle_label}
                          </span>
                          <span className="text-[10px] font-bold bg-[#0B0B0B] border border-[#2A2A2A] text-white px-2 py-1 rounded-full">
                            {brief.duration_bucket}
                          </span>
                          {brief.novelty_status === "fresh_angle" && (
                            <span className="text-[10px] font-black bg-sky-500/15 text-sky-300 border border-sky-500/30 px-2 py-1 rounded-full">
                              زاوية جديدة
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-black text-[#C4FF00] font-display shrink-0">
                          فرصة {brief.opportunity_score}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-white">{brief.primary_title}</h4>
                      <p className="text-xs text-[#9A9A9A] bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3">
                        🎙️ {brief.hook_pattern}
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          onClick={() => handleSaveBrief(brief)}
                          disabled={actionBusyKey === `save-${brief.angle_tag}-${brief.primary_title}`}
                          className="py-2.5 rounded-xl bg-[#0B0B0B] border border-[#2E2E2E] hover:border-[#C4FF00] text-white font-black text-xs"
                        >
                          حفظ ⭐
                        </button>
                        <button
                          onClick={() =>
                            handleConvertIdea({
                              id: idx + 1,
                              title: brief.primary_title,
                              format: brief.target_format === "short" ? "shorts" : "long",
                            })
                          }
                          className="col-span-2 py-2.5 rounded-xl bg-[#C4FF00] text-[#050505] font-black text-xs flex items-center justify-center gap-1.5"
                        >
                          <Target className="w-4 h-4 stroke-[2.5]" />
                          <span>حوّل لخطة 🎯</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {researchData.ideas?.map((idea: any) => (
                    <div key={idea.id} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-black bg-[#C4FF00]/15 text-[#C4FF00] border border-[#C4FF00]/30 px-2.5 py-1 rounded-full">
                          {idea.framework}
                        </span>
                        <span className="text-xs font-black text-[#C4FF00] font-display">CTR {idea.ctr_score}/99</span>
                      </div>
                      <h4 className="text-sm font-black text-white">{idea.title}</h4>
                      <p className="text-xs text-[#9A9A9A] bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3">
                        🎙️ {idea.hook}
                      </p>
                      <button
                        onClick={() => handleConvertIdea(idea)}
                        disabled={convertingId === idea.id}
                        className="w-full py-2.5 rounded-xl bg-[#C4FF00] text-[#050505] font-black text-xs flex items-center justify-center gap-1.5"
                      >
                        <Target className="w-4 h-4 stroke-[2.5]" />
                        <span>{convertingId === idea.id ? "جاري التحويل..." : "حوّلها لهدف في أهدافي 🎯"}</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {researchData.videos?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-[#C4FF00]" />
                    <span>فيديوهات متفوقة (Outliers)</span>
                  </h3>
                  {researchData.videos.map((v: any) => (
                    <a
                      key={v.id}
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block bg-[#141414] border border-[#2A2A2A] hover:border-[#C4FF00] rounded-2xl p-3.5 space-y-1"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <h4 className="text-xs font-black text-white">{v.title}</h4>
                        <span className="text-[10px] font-black bg-[#C4FF00] text-[#050505] px-2 py-0.5 rounded-full font-display">
                          {v.outlier_ratio}x
                        </span>
                      </div>
                      <p className="text-[10px] text-[#9A9A9A]">
                        {v.channel_title} · {v.views.toLocaleString("en-US")} مشاهدة
                      </p>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. فحص قناة */}
      {activeTab === "channel" && (
        <div className="space-y-4">
          {oauthAnalytics?.analytics_summary && (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-white">تحليلات يوتيوب الرسمية (CTR / AVD)</h3>
                <Link href="/account" className="text-[10px] font-black text-[#C4FF00] hover:underline">
                  إدارة الربط
                </Link>
              </div>
              {oauthAnalytics.analytics_summary.videos_count > 0 ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2">
                    <span className="text-[9px] text-[#9A9A9A] block">Impressions</span>
                    <span className="text-xs font-black text-white font-display">
                      {Number(oauthAnalytics.analytics_summary.total_impressions || 0).toLocaleString("en-US")}
                    </span>
                  </div>
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2">
                    <span className="text-[9px] text-[#9A9A9A] block">متوسط CTR</span>
                    <span className="text-xs font-black text-[#C4FF00] font-display">
                      {oauthAnalytics.analytics_summary.avg_ctr !== null ? `${oauthAnalytics.analytics_summary.avg_ctr}%` : "—"}
                    </span>
                  </div>
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2">
                    <span className="text-[9px] text-[#9A9A9A] block">متوسط المشاهدة</span>
                    <span className="text-xs font-black text-white font-display">
                      {oauthAnalytics.analytics_summary.avg_watch_sec !== null ? `${oauthAnalytics.analytics_summary.avg_watch_sec}ث` : "—"}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#9A9A9A]">
                  اربط قناتك عبر OAuth في صفحة حسابي لعرض بيانات Impressions وCTR ومتوسط وقت المشاهدة الرسمية.
                </p>
              )}
            </div>
          )}
          {crossPlatformProfile?.buckets?.length > 0 && (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
              <h3 className="text-xs font-black text-white">مقارنة الأداء عبر المنصات (Z_bucket)</h3>
              <div className="space-y-2">
                {crossPlatformProfile.buckets.map((b: any) => (
                  <div key={b.bucket} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-black text-white uppercase">{b.platform} · {b.format}</span>
                      <span className="text-[10px] text-[#9A9A9A] block">{b.metric_semantics} ({b.sample_size} منشور)</span>
                    </div>
                    <div className="text-left font-display">
                      <span className="text-[#C4FF00] font-black block">{Number(b.median_views).toLocaleString("en-US")} وسيط</span>
                      <span className="text-[10px] text-[#9A9A9A]">أعلى Z={b.top_z_bucket}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {brandFit?.verticals?.length > 0 && (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black text-white">الجاهزية التجارية والبراندات (Brand Fit)</h3>
                <span className="text-[10px] font-black bg-[#0B0B0B] border border-[#2A2A2A] text-[#C4FF00] px-2 py-0.5 rounded-full">
                  {brandFit.commercial_tier} · ثقة {brandFit.confidence_score}%
                </span>
              </div>
              <p className="text-[10px] text-[#9A9A9A]">{brandFit.disclaimer}</p>
              <div className="space-y-1.5">
                {brandFit.verticals.slice(0, 3).map((v: any) => (
                  <div key={v.vertical_slug} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5 flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{v.name_ar}</span>
                    <span className="font-black text-[#C4FF00] font-display">{v.fit_score}/99</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {predictions && (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
              <h3 className="text-xs font-black text-white">معايرة القمع والتنبؤات المحكومة بالأدلة</h3>
              {predictions.funnel_attribution?.diagnosis && (
                <p className="text-[11px] text-[#E0E0E0] bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5">
                  {predictions.funnel_attribution.diagnosis}
                </p>
              )}
              {predictions.best_time?.status === "active" && predictions.best_time?.best_window ? (
                <div className="bg-[#0B0B0B] border border-[#C4FF00]/40 rounded-2xl p-2.5 text-xs">
                  <span className="text-[#C4FF00] font-black block">
                    أفضل نافذة نشر موثقة: {predictions.best_time.best_window.day_ar} — {predictions.best_time.best_window.block_ar}
                  </span>
                </div>
              ) : (
                predictions.gates?.best_time && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-[#9A9A9A]">
                      <span>{predictions.gates.best_time.progress_label}</span>
                      <span className="font-display">{predictions.gates.best_time.progress_pct}%</span>
                    </div>
                    <div className="h-1.5 bg-[#0B0B0B] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#C4FF00]"
                        style={{ width: `${predictions.gates.best_time.progress_pct}%` }}
                      />
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {activeAds?.eligible_campaigns?.length > 0 && (
            <div className="bg-[#141414] border border-[#C4FF00]/35 rounded-3xl p-4 space-y-2.5">
              <h3 className="text-xs font-black text-[#C4FF00]">فرص إعلانية نشطة ومؤهلة لقناتك 📢</h3>
              <div className="space-y-2">
                {activeAds.eligible_campaigns.map((camp: any) => (
                  <div key={camp.id} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">{camp.brand_name} — {camp.campaign_title}</span>
                      <span className="text-[10px] font-black text-[#C4FF00] font-display shrink-0">{camp.payout_display}</span>
                    </div>
                    <p className="text-[10px] text-[#9A9A9A]">
                      الحد الأدنى المستقر: {Number(camp.min_p25_views).toLocaleString("en-US")} مشاهدة · {camp.source_provider}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleAnalyzeChannel} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <input
              type="text"
              required
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              placeholder="@handle أو رابط القناة"
              className="clean-input w-full px-4 py-3 text-xs font-bold"
              dir="ltr"
            />
            <button type="submit" disabled={loadingChannel} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <Video className="w-4 h-4" />
              <span>{loadingChannel ? "جاري السحب..." : "اسحب أرقام القناة 📊"}</span>
            </button>
          </form>

          {channelError && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold text-center">
              {channelError}
            </div>
          )}

          {channelData && (
            <div className="space-y-3">
              <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="text-[10px] text-[#9A9A9A] block">المشتركين</span>
                  <span className="text-sm font-black text-white font-display">
                    {channelData.channel?.subscribers !== null ? channelData.channel.subscribers.toLocaleString("en-US") : "—"}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A9A9A] block">متوسط آخر 10</span>
                  <span className="text-sm font-black text-[#C4FF00] font-display">
                    {(channelData.channel?.avg_recent_views ?? 0).toLocaleString("en-US")}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#9A9A9A] block">الفيديوهات</span>
                  <span className="text-sm font-black text-white font-display">{channelData.channel?.video_count ?? 0}</span>
                </div>
              </div>

              {channelData.videos?.map((v: any) => (
                <a
                  key={v.id}
                  href={v.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block bg-[#141414] border border-[#2A2A2A] hover:border-[#C4FF00] rounded-2xl p-3.5 space-y-1"
                >
                  <h5 className="text-xs font-bold text-white">{v.title}</h5>
                  <div className="flex items-center justify-between text-[10px] text-[#9A9A9A]">
                    <span>{v.published_at}</span>
                    <span className="text-[#C4FF00] flex items-center gap-1 font-display">
                      <Eye className="w-3 h-3" /> {v.views.toLocaleString("en-US")}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. مقيّم العناوين */}
      {activeTab === "scorer" && (
        <div className="space-y-4">
          <form onSubmit={handleScoreTitle} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <input
              type="text"
              required
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="اكتب عنوان الفيديو لقياس قوته قبل النشر..."
              className="clean-input w-full px-4 py-3 text-sm font-bold"
            />
            <button type="submit" className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <BarChart2 className="w-4 h-4" />
              <span>احسب قوة العنوان 🎯</span>
            </button>
          </form>

          {titleScoreData && (
            <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-5 space-y-3 text-center">
              <p className="text-5xl font-black text-[#C4FF00] font-display">
                {titleScoreData.score}
                <span className="text-lg text-[#9A9A9A]">/99</span>
              </p>
              <div className="space-y-1.5 text-right">
                {titleScoreData.reasons?.map((r: string, i: number) => (
                  <p key={i} className="text-xs font-bold text-white flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#C4FF00] shrink-0" />
                    <span>{r}</span>
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. ملخص فيديو المذاكرة والتكرار المتباعد */}
      {activeTab === "study" && (
        <div className="space-y-4">
          <form onSubmit={handleSummarize} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="رابط فيديو الكورس على YouTube..."
              className="clean-input w-full px-3.5 py-3 text-xs font-bold"
              dir="ltr"
            />
            <textarea
              rows={3}
              value={rawNotes}
              onChange={(e) => setRawNotes(e.target.value)}
              placeholder="أو الصق ملاحظات الدرس لاستخراج أهم النقاط..."
              className="clean-input w-full px-3.5 py-2.5 text-xs font-medium"
            />
            <button type="submit" disabled={summarizing} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <BookOpen className="w-4 h-4" />
              <span>{summarizing ? "جاري التلخيص..." : "لخّص الدرس الآن 📚"}</span>
            </button>
          </form>

          {studyResult && (
            <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 space-y-3">
              <h3 className="text-sm font-black text-white">{studyResult.title}</h3>
              {studyResult.chapters?.length > 0 && (
                <div className="space-y-1 pt-2 border-t border-[#242424]">
                  <h4 className="text-xs font-black text-[#C4FF00]">📌 فصول الفيديو:</h4>
                  {studyResult.chapters.map((ch: any, idx: number) => (
                    <div key={idx} className="text-xs flex items-center gap-2 text-[#E0E0E0]">
                      <span className="text-[#C4FF00] font-display font-bold">{ch.time}</span>
                      <span>{ch.title}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-2 pt-2 border-t border-[#242424]">
                <h4 className="text-xs font-black text-[#C4FF00]">📝 أهم النقاط:</h4>
                {studyResult.key_points?.map((pt: string, idx: number) => (
                  <div key={idx} className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5 text-xs text-white flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#C4FF00] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleScheduleReview}
                className="w-full py-3 rounded-2xl bg-[#C4FF00] text-[#050505] font-black text-xs flex items-center justify-center gap-2"
              >
                <CalendarClock className="w-4 h-4" />
                <span>جدول مراجعة الدرس (3، 7، 21 يوم) في مهامي 🧠</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
