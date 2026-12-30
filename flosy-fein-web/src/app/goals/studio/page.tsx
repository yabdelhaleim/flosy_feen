"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getUser, studioApi, copilotApi } from "@/lib/api";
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
          <p className="text-[10px] font-bold tracking-[0.22em] text-[#C4FF00] uppercase">
            VANTA SMART TOOLS
          </p>
          <h1 className="text-2xl font-black mt-0.5">أدوات التخصص الذكية 🛠️</h1>
        </div>

        <Link
          href="/profile"
          className="px-3 py-2 rounded-2xl bg-[#141414] border border-[#2A2A2A] text-[10px] font-bold text-[#C4FF00] flex items-center gap-1 hover:border-[#C4FF00]"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>API Key</span>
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
                <option value="EG">🇪🇬 مصر (EG)</option>
                <option value="SA">🇸🇦 السعودية (SA)</option>
                <option value="AE">🇦🇪 الإمارات (AE)</option>
                <option value="US">🇺🇸 أمريكا (US)</option>
                <option value="GLOBAL">🌍 عالمي</option>
              </select>

              <select value={format} onChange={(e) => setFormat(e.target.value)} className="clean-input px-3 py-2.5 text-xs font-bold">
                <option value="all">كل الصيغ</option>
                <option value="shorts">Shorts / Reels</option>
                <option value="long">فيديو طويل</option>
              </select>
            </div>

            <button type="submit" disabled={loadingResearch} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>{loadingResearch ? "جاري البحث والتحليل..." : "ولّد أفكار من الترند بدون AI ⚡"}</span>
            </button>
          </form>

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
              <span>{summarizing ? "جاري التلخيص..." : "لخّص الدرس الآن بدون AI 📚"}</span>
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
