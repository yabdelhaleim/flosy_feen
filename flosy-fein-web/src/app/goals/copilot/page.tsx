"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copilotApi, getUser } from "@/lib/api";
import {
  ArrowRight,
  Bot,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  Zap,
  BookOpen,
  Radar,
  HeartPulse,
  CheckCircle2,
  CalendarClock,
} from "lucide-react";

const DOMAINS = [
  { id: "content", label: "صناعة محتوى (YouTube)", defaultObj: "subscribers", placeholder: "@handle أو رابط القناة" },
  { id: "coding", label: "برمجة وتطوير (GitHub)", defaultObj: "commits", placeholder: "اسم المستخدم على GitHub" },
  { id: "business", label: "بيزنس ومبيعات", defaultObj: "revenue", placeholder: "مثال: متجر إلكتروني" },
  { id: "study", label: "مذاكرة وكورسات", defaultObj: "lessons", placeholder: "اسم الكورس أو المادة" },
  { id: "finance", label: "ادخار واستثمار", defaultObj: "savings", placeholder: "مثال: حصالة الطوارئ" },
];

const OBJECTIVES: Record<string, { id: string; label: string }[]> = {
  content: [
    { id: "subscribers", label: "زيادة المشتركين (Followers)" },
    { id: "views", label: "زيادة المشاهدات (Views)" },
    { id: "engagement", label: "رفع التفاعل (%)" },
  ],
  coding: [{ id: "commits", label: "عدد الـ Commits والتطوير" }],
  business: [{ id: "revenue", label: "صافي المبيعات / العملاء" }],
  study: [{ id: "lessons", label: "عدد الدروس / الساعات" }],
  finance: [{ id: "savings", label: "المبلغ المدخر (ج.م)" }],
};

export default function GrowthCopilotPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"copilot" | "study">("copilot");
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [toast, setToast] = useState("");

  // نموذج إنشاء حملة جديدة
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("content");
  const [objective, setObjective] = useState("subscribers");
  const [sourceId, setSourceId] = useState("");
  const [competitor1, setCompetitor1] = useState("");
  const [targetGain, setTargetGain] = useState("1000");
  const [durationDays, setDurationDays] = useState("30");
  const [creating, setCreating] = useState(false);

  // ملخص فيديوهات المذاكرة (بدون AI)
  const [videoUrl, setVideoUrl] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [summarizing, setSummarizing] = useState(false);
  const [studyResult, setStudyResult] = useState<any>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadList = async (pickId?: number) => {
    try {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      const list = await copilotApi.getCampaigns();
      setCampaigns(list || []);
      const targetId = pickId ?? selectedId ?? list?.[0]?.campaign?.id ?? null;
      if (targetId) {
        setSelectedId(targetId);
        const d = await copilotApi.getCampaignDetail(targetId);
        setDetail(d);
      } else {
        setDetail(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const handleSelectCampaign = async (id: number) => {
    setSelectedId(id);
    setLoading(true);
    try {
      const d = await copilotApi.getCampaignDetail(id);
      setDetail(d);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await copilotApi.createCampaign({
        title: title.trim(),
        domain,
        objective,
        source_identifier: sourceId.trim() || undefined,
        competitor_sources: competitor1.trim() ? [competitor1.trim()] : [],
        target_gain: parseFloat(targetGain) || 1000,
        duration_days: parseInt(durationDays, 10) || 30,
      });
      setShowNewForm(false);
      setTitle("");
      setSourceId("");
      setCompetitor1("");
      showToast(res.message || "تم إطلاق الخطة 🚀");
      await loadList(res.data?.id);
    } catch (err: any) {
      showToast(err?.message || "تعذر إنشاء الخطة");
    } finally {
      setCreating(false);
    }
  };

  const handleSync = async (useManual = false) => {
    if (!selectedId) return;
    setSyncing(true);
    try {
      const val = useManual && manualInput ? parseFloat(manualInput) : undefined;
      const res = await copilotApi.syncCampaign(selectedId, val);
      setDetail(res.data);
      setManualInput("");
      showToast(res.message || "تم التحديث ⚡");
    } catch (err: any) {
      showToast(err?.message || "تعذر المزامنة");
    } finally {
      setSyncing(false);
    }
  };

  const handleConvertAction = async (actionTitle: string) => {
    if (!selectedId || !actionTitle) return;
    try {
      const res = await copilotApi.actionToGoal(selectedId, actionTitle);
      showToast(res.message || "تمت الإضافة لمهام أهدافي 🎯");
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل تريد حذف خطة النمو هذه؟")) return;
    await copilotApi.deleteCampaign(id);
    setSelectedId(null);
    await loadList();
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

  const currentDomainMeta = DOMAINS.find((d) => d.id === domain) || DOMAINS[0];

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
              VANTA CO-PILOT
            </p>
            <h1 className="text-xl font-black">المساعد الذكي للخطة 🤖</h1>
          </div>
        </div>

        <button
          onClick={() => setShowNewForm(!showNewForm)}
          className="bg-[#C4FF00] text-[#050505] px-3 py-2 rounded-2xl font-black text-xs flex items-center gap-1"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>خطة جديدة</span>
        </button>
      </div>

      {/* التبويب الموحد: مدير النمو / ملخص المذاكرة */}
      <div className="grid grid-cols-2 gap-2 bg-[#141414] p-1.5 rounded-2xl border border-[#2A2A2A]">
        <button
          onClick={() => setActiveTab("copilot")}
          className={`py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
            activeTab === "copilot" ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
          }`}
        >
          <Bot className="w-4 h-4" />
          <span>مدير النمو (كل المجالات)</span>
        </button>

        <button
          onClick={() => setActiveTab("study")}
          className={`py-2.5 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
            activeTab === "study" ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>ملخص فيديو والمذاكرة</span>
        </button>
      </div>

      {/* نموذج إنشاء خطة موحدة */}
      {showNewForm && (
        <form
          onSubmit={handleCreateCampaign}
          className="bg-[#141414] border border-[#C4FF00]/45 rounded-3xl p-4 space-y-3 animate-fadeIn"
        >
          <h3 className="text-sm font-black text-white">إطلاق خطة نمو ذكية (30 يوم أو حسب اختيارك)</h3>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="اسم الخطة (مثلاً: الوصول لـ 1000 مشترك / 30 يوم برمجة)"
            className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={domain}
              onChange={(e) => {
                const d = e.target.value;
                setDomain(d);
                setObjective(DOMAINS.find((x) => x.id === d)?.defaultObj || "subscribers");
              }}
              className="clean-input px-3 py-2.5 text-xs font-bold"
            >
              {DOMAINS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>

            <select
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="clean-input px-3 py-2.5 text-xs font-bold"
            >
              {(OBJECTIVES[domain] || []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            placeholder={`المصدر التلقائي: ${currentDomainMeta.placeholder}`}
            className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
          />

          {domain === "content" && (
            <input
              type="text"
              value={competitor1}
              onChange={(e) => setCompetitor1(e.target.value)}
              placeholder="اختياري: @handle قناة منافسة لكشف الفجوات الذهبية"
              className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
              dir="ltr"
            />
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-bold text-[#9A9A9A] block mb-1">التارجت المطلوب زيادته</label>
              <input
                type="number"
                required
                min="1"
                value={targetGain}
                onChange={(e) => setTargetGain(e.target.value)}
                className="clean-input w-full px-3 py-2 text-xs font-black text-[#C4FF00]"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold text-[#9A9A9A] block mb-1">المدة (بالأيام)</label>
              <input
                type="number"
                required
                min="7"
                max="365"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="clean-input w-full px-3 py-2 text-xs font-black text-white"
              />
            </div>
          </div>

          <button type="submit" disabled={creating} className="btn-primary-orange w-full py-3 text-xs">
            {creating ? "جاري سحب الأرقام وتجهيز الخطة..." : "ابدأ المتابعة اليومية الآن 🚀"}
          </button>
        </form>
      )}

      {/* ══════════════ تبويب 1: مدير النمو ══════════════ */}
      {activeTab === "copilot" && (
        <div className="space-y-4">
          {loading ? (
            <div className="py-16 flex justify-center">
              <div className="w-8 h-8 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
            </div>
          ) : campaigns.length === 0 ? (
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-6 text-center space-y-3">
              <Bot className="w-10 h-10 mx-auto text-[#C4FF00]" />
              <h3 className="text-base font-black">لا توجد خطة نمو نشطة بعد</h3>
              <p className="text-xs text-[#9A9A9A] leading-relaxed">
                حدد هدفك (مثلاً +1,000 مشترك أو 30 يوم برمجة أو مبيعات) والمساعد هيسحب أرقامك يومياً ويقولك تهتم بإيه النهاردة!
              </p>
              <button onClick={() => setShowNewForm(true)} className="btn-primary-orange px-5 py-3 text-xs">
                + أنشئ أول خطة ذكية
              </button>
            </div>
          ) : (
            <>
              {/* شريط التبديل بين الخطط */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                {campaigns.map((item: any) => {
                  const c = item.campaign;
                  const active = c.id === selectedId;
                  return (
                    <button
                      key={c.id}
                      onClick={() => handleSelectCampaign(c.id)}
                      className={`px-3.5 py-2 rounded-2xl text-xs font-black shrink-0 border ${
                        active
                          ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00]"
                          : "bg-[#141414] text-[#9A9A9A] border-[#2A2A2A]"
                      }`}
                    >
                      {c.title}
                    </button>
                  );
                })}
              </div>

              {detail && (
                <div className="space-y-4">
                  {/* 1. عداد التارجت والوتيرة اليومية */}
                  <div className="bg-[#141414] border border-[#2E2E2E] rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold text-[#C4FF00] uppercase">
                          DAY {detail.pace.days_elapsed} · {detail.pace.days_remaining} DAYS LEFT
                        </span>
                        <h2 className="text-base font-black text-white mt-0.5">{detail.campaign.title}</h2>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleSync(false)}
                          disabled={syncing}
                          className="p-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#C4FF00]"
                          title="مزامنة الأرقام الآن"
                        >
                          <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
                        </button>
                        <button
                          onClick={() => handleDelete(detail.campaign.id)}
                          className="p-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-3xl font-black text-white font-display">
                          {detail.pace.gained.toLocaleString("en-US")}
                        </span>
                        <span className="text-xs font-bold text-[#9A9A9A] mr-1.5">
                          / {detail.pace.target_gain.toLocaleString("en-US")}
                        </span>
                      </div>
                      <span className="text-xl font-black text-[#C4FF00] font-display">
                        {detail.pace.progress_pct}%
                      </span>
                    </div>

                    <div className="w-full h-3 bg-[#0B0B0B] border border-[#242424] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#C4FF00] transition-all duration-500"
                        style={{ width: `${detail.pace.progress_pct}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                      <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5">
                        <span className="text-[#9A9A9A] block">معدلك الحالي</span>
                        <strong className="text-white font-display">
                          {detail.pace.current_daily_rate} / يوم
                        </strong>
                      </div>
                      <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5">
                        <span className="text-[#9A9A9A] block">المطلوب للوصول في الميعاد</span>
                        <strong className="text-[#C4FF00] font-display">
                          {detail.pace.required_daily_rate} / يوم
                        </strong>
                      </div>
                    </div>

                    {/* تحديث يدوي اختياري */}
                    <div className="flex gap-2 pt-1">
                      <input
                        type="number"
                        value={manualInput}
                        onChange={(e) => setManualInput(e.target.value)}
                        placeholder={`تحديث الرقم الحالي يدوياً (الحالي: ${detail.pace.current})`}
                        className="clean-input flex-1 px-3 py-2 text-xs font-bold"
                      />
                      <button
                        onClick={() => handleSync(true)}
                        disabled={!manualInput || syncing}
                        className="px-3.5 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#C4FF00] text-xs font-black"
                      >
                        تحديث
                      </button>
                    </div>
                  </div>

                  {/* 2. توصية المدرب الاستباقي وفكرة النهاردة */}
                  {detail.coach && (
                    <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Zap className="w-4 h-4 text-[#C4FF00]" />
                        <h3 className="text-xs font-black text-[#C4FF00]">توصية المساعد الذكي النهاردة</h3>
                      </div>
                      <p className="text-xs font-black text-white leading-snug">{detail.coach.headline}</p>
                      <p className="text-xs text-[#9A9A9A] leading-relaxed">{detail.coach.priority_focus}</p>

                      {detail.coach.daily_action?.title && (
                        <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3.5 space-y-2">
                          <span className="text-[10px] font-black text-[#C4FF00] block">⚡ خطوة النهاردة المقترحة:</span>
                          <p className="text-xs font-black text-white">{detail.coach.daily_action.title}</p>
                          <p className="text-[11px] text-[#9A9A9A]">{detail.coach.daily_action.hook}</p>
                          <button
                            onClick={() => handleConvertAction(detail.coach.daily_action.title)}
                            className="w-full mt-1 py-2.5 rounded-xl bg-[#C4FF00] text-[#050505] text-xs font-black flex items-center justify-center gap-1.5"
                          >
                            <Target className="w-4 h-4 stroke-[2.5]" />
                            <span>حوّلها لمهمة النهاردة في أهدافي 🎯</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3. طبيب الفيديو الـ 48 ساعة */}
                  {detail.insights?.latest_video_check && (
                    <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <HeartPulse className="w-4 h-4 text-[#C4FF00]" />
                        <h3 className="text-xs font-black text-white">فحص آخر فيديو (48h Rescue)</h3>
                      </div>
                      <p className="text-xs text-[#E0E0E0] leading-relaxed">
                        {detail.insights.latest_video_check.message}
                      </p>
                    </div>
                  )}

                  {/* 4. رادار فجوة المنافسين */}
                  {detail.insights?.competitor_gaps?.length > 0 && (
                    <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <Radar className="w-4 h-4 text-[#C4FF00]" />
                        <h3 className="text-xs font-black text-white">فجوات ذهبية عند المنافسين</h3>
                      </div>
                      {detail.insights.competitor_gaps.map((g: any, i: number) => (
                        <div key={i} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 space-y-1">
                          <span className="text-[10px] font-bold text-[#C4FF00]">{g.competitor}</span>
                          <p className="text-xs font-bold text-white">{g.title}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ══════════════ تبويب 2: ملخص فيديو والمذاكرة (بدون AI) ══════════════ */}
      {activeTab === "study" && (
        <div className="space-y-4">
          <form onSubmit={handleSummarize} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
                رابط فيديو الكورس على يوتيوب (يسحب الفصول والتفريغ النصي تلقائياً)
              </label>
              <input
                type="text"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="clean-input w-full px-3.5 py-3 text-xs font-bold"
                dir="ltr"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
                أو الصق ملاحظات/نص الدرس (اختياري)
              </label>
              <textarea
                rows={3}
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="الصق أي نص هنا لاستخراج أهم النقط وبطاقات المذاكرة..."
                className="clean-input w-full px-3.5 py-2.5 text-xs font-medium"
              />
            </div>

            <button type="submit" disabled={summarizing} className="btn-primary-orange w-full py-3 text-xs flex items-center justify-center gap-2">
              <BookOpen className="w-4 h-4" />
              <span>{summarizing ? "جاري استخراج الملخص..." : "لخّص الدرس الآن بدون AI 📚"}</span>
            </button>
          </form>

          {studyResult && (
            <div className="space-y-4">
              <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold text-[#C4FF00]">
                      {studyResult.has_captions ? "تم استخراج التفريغ النصي ✅" : "ملخص من الفصول/الملاحظات"}
                    </span>
                    <h3 className="text-sm font-black text-white mt-0.5">{studyResult.title}</h3>
                  </div>
                </div>

                {/* الفصول */}
                {studyResult.chapters?.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[#242424]">
                    <h4 className="text-xs font-black text-[#C4FF00]">📌 فهرس وفصول الفيديو:</h4>
                    <div className="space-y-1">
                      {studyResult.chapters.map((ch: any, idx: number) => (
                        <div key={idx} className="text-xs flex items-center gap-2 text-[#E0E0E0]">
                          <span className="text-[#C4FF00] font-display font-bold">{ch.time}</span>
                          <span>{ch.title}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* أهم النقط */}
                <div className="space-y-2 pt-2 border-t border-[#242424]">
                  <h4 className="text-xs font-black text-[#C4FF00]">📝 أهم النقاط المركزة:</h4>
                  {studyResult.key_points?.map((pt: string, idx: number) => (
                    <div key={idx} className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5 text-xs text-white flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C4FF00] shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{pt}</span>
                    </div>
                  ))}
                </div>

                <button
                  onClick={handleScheduleReview}
                  className="w-full py-3 rounded-2xl bg-[#C4FF00] text-[#050505] font-black text-xs flex items-center justify-center gap-2"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>جدول مراجعة الدرس (بعد 3، 7، 21 يوم) في أهدافي 🧠</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
