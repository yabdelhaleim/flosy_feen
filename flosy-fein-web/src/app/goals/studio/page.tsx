"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getUser, studioApi } from "@/lib/api";
import {
  ArrowRight,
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
} from "lucide-react";

export default function ContentStudioPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"research" | "channel" | "scorer">("research");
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

  useEffect(() => {
    if (!getUser()) {
      router.push("/auth/login");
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

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-5 space-y-5 select-none">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-[0_0_20px_rgba(196,255,0,0.4)]">
          {toast}
        </div>
      )}

      {/* الهيدر */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/goals"
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[10px] font-bold tracking-[0.22em] text-[#C4FF00] uppercase">
              VANTA CONTENT STUDIO
            </p>
            <h1 className="text-xl font-black text-white">استوديو المحتوى الذكي 🎬</h1>
          </div>
        </div>

        <Link
          href="/profile"
          className="px-3 py-2 rounded-xl bg-[#141414] border border-[#2A2A2A] text-[10px] font-bold text-[#C4FF00] flex items-center gap-1 hover:border-[#C4FF00]"
          title="إعداد مفتاح YouTube API الاختياري"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>API Key</span>
        </Link>
      </div>

      {/* التبويبات الثلاث */}
      <div className="grid grid-cols-3 gap-2 bg-[#141414] p-1.5 rounded-2xl border border-[#2A2A2A]">
        {[
          { id: "research", label: "أفكار وترند ⚡" },
          { id: "channel", label: "فحص قناة 📊" },
          { id: "scorer", label: "مقيّم العناوين 🎯" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`py-2.5 rounded-xl text-xs font-black transition-all ${
              activeTab === t.id
                ? "bg-[#C4FF00] text-[#050505] shadow-md"
                : "text-[#9A9A9A] hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ══════════════ 1. بحث الأفكار والترند ══════════════ */}
      {activeTab === "research" && (
        <div className="space-y-4">
          <form onSubmit={(e) => handleResearch(e)} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <div className="relative">
              <input
                type="text"
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="اكتب مجالك أو موضوعك (مثال: برمجة، طبخ، عقارات)"
                className="clean-input w-full px-4 py-3.5 pl-11 text-sm font-bold"
              />
              <Search className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="clean-input px-3 py-2.5 text-xs font-bold"
              >
                <option value="EG">🇪🇬 مصر (EG)</option>
                <option value="SA">🇸🇦 السعودية (SA)</option>
                <option value="AE">🇦🇪 الإمارات (AE)</option>
                <option value="US">🇺🇸 أمريكا (US)</option>
                <option value="GLOBAL">🌍 عالمي</option>
              </select>

              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="clean-input px-3 py-2.5 text-xs font-bold"
              >
                <option value="all">كل الصيغ (YouTube + Reels)</option>
                <option value="shorts">فيديو قصير (Shorts / TikTok)</option>
                <option value="long">فيديو طويل (YouTube)</option>
              </select>
            </div>

            <button type="submit" disabled={loadingResearch} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>{loadingResearch ? "جاري التحليل وسحب الأرقام..." : "ابحث وولّد أفكار بدون AI ⚡"}</span>
            </button>
          </form>

          {researchData && (
            <div className="space-y-4">
              {/* شريط الحالة */}
              <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 flex items-center justify-between text-[11px]">
                <span className="text-[#9A9A9A] font-bold">مصدر البيانات:</span>
                <span className="text-[#C4FF00] font-black">
                  {researchData.has_api_key
                    ? "YouTube API v3 + Trends + Autocomplete ✅"
                    : "المصادر المجانية (YouTube Suggest + Google Trends) ⚡"}
                </span>
              </div>

              {/* إحصائيات سريعة لو API شغال */}
              {researchData.stats?.videos_analyzed > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
                    <span className="text-[10px] text-[#9A9A9A] font-bold block">متوسط المشاهدات</span>
                    <span className="text-sm font-black text-white font-display">
                      {researchData.stats.avg_views.toLocaleString("en-US")}
                    </span>
                  </div>
                  <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
                    <span className="text-[10px] text-[#9A9A9A] font-bold block">نسبة التفاعل</span>
                    <span className="text-sm font-black text-[#C4FF00] font-display">
                      {researchData.stats.avg_engagement}%
                    </span>
                  </div>
                  <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-3 text-center">
                    <span className="text-[10px] text-[#9A9A9A] font-bold block">أعلى فرصة</span>
                    <span className="text-sm font-black text-[#C4FF00] font-display">
                      {researchData.stats.top_opportunity_score}/99
                    </span>
                  </div>
                </div>
              )}

              {/* كلمات بحث الجمهور الحقيقية */}
              {researchData.suggestions?.length > 0 && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#C4FF00]" />
                    <span>ما يبحث عنه الجمهور الآن على يوتيوب</span>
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

              {/* الأفكار والهوكات المولدة بدون AI */}
              <div className="space-y-3">
                <h3 className="text-sm font-black text-white">💡 أفكار جاهزة للتصوير (مبنية على الأرقام)</h3>
                {researchData.ideas?.map((idea: any) => (
                  <div key={idea.id} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black bg-[#C4FF00]/15 text-[#C4FF00] border border-[#C4FF00]/30 px-2.5 py-1 rounded-full">
                        {idea.framework}
                      </span>
                      <span className="text-xs font-black text-[#C4FF00] font-display">
                        CTR {idea.ctr_score}/99
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-white leading-snug">{idea.title}</h4>

                    <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 space-y-1">
                      <span className="text-[10px] font-black text-[#C4FF00] block">🎙️ الهوك (أول 3 ثواني):</span>
                      <p className="text-xs text-[#E0E0E0] leading-relaxed">{idea.hook}</p>
                    </div>

                    <ul className="space-y-1 text-[11px] text-[#9A9A9A] pr-1">
                      {idea.outline?.map((step: string, idx: number) => (
                        <li key={idx}>• {step}</li>
                      ))}
                    </ul>

                    <button
                      onClick={() => handleConvertIdea(idea)}
                      disabled={convertingId === idea.id}
                      className="w-full py-2.5 rounded-xl bg-[#C4FF00] text-[#050505] font-black text-xs flex items-center justify-center gap-1.5"
                    >
                      <Target className="w-4 h-4 stroke-[2.5]" />
                      <span>
                        {convertingId === idea.id ? "جاري التحويل..." : "حوّلها لهدف وخطوات في أهدافي 🎯"}
                      </span>
                    </button>
                  </div>
                ))}
              </div>

              {/* الفيديوهات الأعلى أداءً (عند وجود API Key) */}
              {researchData.videos?.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-[#C4FF00]" />
                    <span>أقوى فيديوهات المنافسين (Outliers)</span>
                  </h3>
                  {researchData.videos.map((v: any) => (
                    <a
                      key={v.id}
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block bg-[#141414] border border-[#2A2A2A] hover:border-[#C4FF00] rounded-2xl p-3.5 space-y-1.5"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <h4 className="text-xs font-black text-white leading-snug">{v.title}</h4>
                        <span className="text-[10px] font-black bg-[#C4FF00] text-[#050505] px-2 py-0.5 rounded-full shrink-0 font-display">
                          {v.outlier_ratio}x
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[#9A9A9A] font-bold">
                        <span>{v.channel_title}</span>
                        <span className="text-[#C4FF00] font-display">
                          {v.views.toLocaleString("en-US")} مشاهدة · تفاعل {v.engagement_rate}%
                        </span>
                      </div>
                    </a>
                  ))}
                </div>
              )}

              {/* ترندات جوجل اليومية */}
              {researchData.trends?.length > 0 && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <h3 className="text-xs font-black text-white">🔥 ترندات جوجل اليوم ({researchData.region})</h3>
                  <div className="space-y-1.5">
                    {researchData.trends.map((tr: any, i: number) => (
                      <button
                        key={i}
                        onClick={() => handleResearch(undefined, tr.title)}
                        className="w-full text-right bg-[#0B0B0B] border border-[#242424] hover:border-[#C4FF00] rounded-xl px-3 py-2 flex items-center justify-between text-xs font-bold"
                      >
                        <span className="text-white">{tr.title}</span>
                        <span className="text-[10px] text-[#C4FF00] font-display">{tr.traffic}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══════════════ 2. فاحص قنوات يوتيوب ══════════════ */}
      {activeTab === "channel" && (
        <div className="space-y-4">
          <form onSubmit={handleAnalyzeChannel} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <label className="block text-xs font-bold text-[#9A9A9A]">
              رابط القناة أو الـ Handle (مثال: @MrBeast أو رابط YouTube)
            </label>
            <input
              type="text"
              required
              value={channelInput}
              onChange={(e) => setChannelInput(e.target.value)}
              placeholder="https://youtube.com/@handle أو @username"
              className="clean-input w-full px-4 py-3 text-xs font-bold"
              dir="ltr"
            />
            <button type="submit" disabled={loadingChannel} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <Video className="w-4 h-4" />
              <span>{loadingChannel ? "جاري سحب الأرقام..." : "اسحب أرقام القناة الآن 📊"}</span>
            </button>
          </form>

          {channelError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold text-center">
              {channelError}
            </div>
          )}

          {channelData && (
            <div className="space-y-4">
              <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-white">{channelData.channel?.title}</h3>
                  <span className="text-[10px] font-bold bg-[#1D1D1D] text-[#C4FF00] px-2.5 py-1 rounded-full">
                    {channelData.mode === "free_rss" ? "RSS مجاني" : "API v3"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5">
                    <span className="text-[10px] text-[#9A9A9A] block">المشتركين</span>
                    <span className="text-sm font-black text-white font-display">
                      {channelData.channel?.subscribers !== null
                        ? channelData.channel.subscribers.toLocaleString("en-US")
                        : "—"}
                    </span>
                  </div>
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5">
                    <span className="text-[10px] text-[#9A9A9A] block">متوسط آخر 10</span>
                    <span className="text-sm font-black text-[#C4FF00] font-display">
                      {(channelData.channel?.avg_recent_views ?? 0).toLocaleString("en-US")}
                    </span>
                  </div>
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5">
                    <span className="text-[10px] text-[#9A9A9A] block">الفيديوهات</span>
                    <span className="text-sm font-black text-white font-display">
                      {channelData.channel?.video_count ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h4 className="text-xs font-black text-[#9A9A9A]">أحدث الفيديوهات وأدائها:</h4>
                {channelData.videos?.map((v: any) => (
                  <a
                    key={v.id}
                    href={v.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block bg-[#141414] border border-[#2A2A2A] hover:border-[#C4FF00] rounded-2xl p-3.5 space-y-1.5"
                  >
                    <h5 className="text-xs font-bold text-white leading-snug">{v.title}</h5>
                    <div className="flex items-center justify-between text-[10px] text-[#9A9A9A] font-bold">
                      <span>{v.published_at}</span>
                      <span className="text-[#C4FF00] flex items-center gap-1 font-display">
                        <Eye className="w-3 h-3" /> {v.views.toLocaleString("en-US")}
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════ 3. مقيّم العناوين ══════════════ */}
      {activeTab === "scorer" && (
        <div className="space-y-4">
          <form onSubmit={handleScoreTitle} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <label className="block text-xs font-bold text-[#9A9A9A]">
              اكتب عنوان الفيديو بتاعك نقيس قوته قبل النشر:
            </label>
            <input
              type="text"
              required
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="مثال: 5 أخطاء دمرت قناتي في 2026"
              className="clean-input w-full px-4 py-3 text-sm font-bold"
            />
            <button type="submit" className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <BarChart2 className="w-4 h-4" />
              <span>احسب قوة العنوان (CTR Score) 🎯</span>
            </button>
          </form>

          {titleScoreData && (
            <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-5 space-y-3 text-center">
              <p className="text-[10px] font-bold text-[#9A9A9A] uppercase">CTR POWER SCORE</p>
              <p className="text-5xl font-black text-[#C4FF00] font-display">
                {titleScoreData.score}
                <span className="text-lg text-[#9A9A9A]">/99</span>
              </p>
              <div className="space-y-1.5 text-right pt-2">
                {titleScoreData.reasons?.length > 0 ? (
                  titleScoreData.reasons.map((r: string, i: number) => (
                    <p key={i} className="text-xs font-bold text-white flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#C4FF00] shrink-0" />
                      <span>{r}</span>
                    </p>
                  ))
                ) : (
                  <p className="text-xs text-[#9A9A9A]">
                    نصيحة: أضف رقم أو كلمة فضول (إزاي، سر، أخطاء) لرفع التقييم!
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
