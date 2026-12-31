"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copilotApi, getUser } from "@/lib/api";
import GoalsSubNav from "@/components/GoalsSubNav";
import GrowthWorkspaceNav from "@/components/GrowthWorkspaceNav";
import {
  Bot,
  Plus,
  RefreshCw,
  Target,
  Trash2,
  Zap,
  Radar,
  HeartPulse,
  Dna,
  Wallet,
  TrendingUp,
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
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [showNewForm, setShowNewForm] = useState(false);
  const [campaignView, setCampaignView] = useState<"action" | "insights" | "tools">("action");
  const [toast, setToast] = useState("");

  // نموذج إنشاء حملة
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("content");
  const [objective, setObjective] = useState("subscribers");
  const [sourceId, setSourceId] = useState("");
  const [competitor1, setCompetitor1] = useState("");
  const [competitor2, setCompetitor2] = useState("");
  const [competitor3, setCompetitor3] = useState("");
  const [targetGain, setTargetGain] = useState("1000");
  const [durationDays, setDurationDays] = useState("30");
  const [creating, setCreating] = useState(false);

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
      const competitors = [competitor1, competitor2, competitor3]
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await copilotApi.createCampaign({
        title: title.trim(),
        domain,
        objective,
        source_identifier: sourceId.trim() || undefined,
        competitor_sources: competitors,
        target_gain: parseFloat(targetGain) || 1000,
        duration_days: parseInt(durationDays, 10) || 30,
      });
      setShowNewForm(false);
      setTitle("");
      setSourceId("");
      setCompetitor1("");
      setCompetitor2("");
      setCompetitor3("");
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

  const currentDomainMeta = DOMAINS.find((d) => d.id === domain) || DOMAINS[0];

  const statusBadgeMap: Record<string, { label: string; cls: string }> = {
    completed: { label: "مكتمل 🏆", cls: "bg-[#C4FF00] text-[#050505]" },
    ahead: { label: "سابق الخطة 🚀", cls: "bg-[#C4FF00]/20 text-[#C4FF00] border border-[#C4FF00]/40" },
    on_track: { label: "على المسار ✅", cls: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" },
    behind: { label: "تأخير — محتاج تسريع ⚡", cls: "bg-amber-500/15 text-amber-300 border border-amber-500/40" },
  };

  const snapshots = detail?.campaign?.snapshots || [];
  const maxSnapVal = Math.max(1, ...snapshots.map((s: any) => Number(s.metric_value || 0)));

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
          <h1 className="text-2xl font-black mt-0.5">مدير النمو الذكي 🤖</h1>
        </div>

        <button
          onClick={() => setShowNewForm(!showNewForm)}
          className="bg-[#C4FF00] text-[#050505] px-3.5 py-2.5 rounded-2xl font-black text-xs flex items-center gap-1"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>خطة جديدة</span>
        </button>
      </div>

      {/* شريط التنقل الموحد + مبدل مساحة النمو والأدوات */}
      <GoalsSubNav />
      <GrowthWorkspaceNav activeDomain={detail?.campaign?.domain || null} />

      {/* نموذج إنشاء خطة موحدة (مع دعم حتى 3 منافسين) */}
      {showNewForm && (
        <form
          onSubmit={handleCreateCampaign}
          className="bg-[#141414] border border-[#C4FF00]/45 rounded-3xl p-4 space-y-3 animate-fadeIn"
        >
          <h3 className="text-sm font-black text-white">إطلاق خطة نمو ذكية</h3>

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="اسم الخطة (مثلاً: الوصول لـ 1000 مشترك في 30 يوم)"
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
            <div className="space-y-2 pt-1">
              <label className="block text-[10px] font-bold text-[#9A9A9A]">
                قنوات منافسين لرادار الفجوات (اختياري — حتى 3 قنوات):
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={competitor1}
                  onChange={(e) => setCompetitor1(e.target.value)}
                  placeholder="@منافس1"
                  className="clean-input px-2.5 py-2 text-[11px] font-bold"
                  dir="ltr"
                />
                <input
                  type="text"
                  value={competitor2}
                  onChange={(e) => setCompetitor2(e.target.value)}
                  placeholder="@منافس2"
                  className="clean-input px-2.5 py-2 text-[11px] font-bold"
                  dir="ltr"
                />
                <input
                  type="text"
                  value={competitor3}
                  onChange={(e) => setCompetitor3(e.target.value)}
                  placeholder="@منافس3"
                  className="clean-input px-2.5 py-2 text-[11px] font-bold"
                  dir="ltr"
                />
              </div>
            </div>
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

      {/* محتوى لوحة مدير النمو */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <div className="w-8 h-8 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
        </div>
      ) : campaigns.length === 0 ? (
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-6 text-center space-y-3">
          <Bot className="w-10 h-10 mx-auto text-[#C4FF00]" />
          <h3 className="text-base font-black">ابدأ أول خطة نمو ذكية</h3>
          <p className="text-xs text-[#9A9A9A] leading-relaxed">
            حدد التارجت (مثلاً +1,000 مشترك أو 50 Commit أو 10,000 ج.م مبيعات) والمنافسين، والنظام هيسحب الأرقام يومياً ويطلعلك خطة عمل مركزة!
          </p>
          <button onClick={() => setShowNewForm(true)} className="btn-primary-orange px-5 py-3 text-xs">
            + أنشئ أول خطة ذكية
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* التبديل بين الحملات */}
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
              {/* تبويبات داخلية لمنع تكدس المعلومات في شاشة واحدة */}
              <div className="grid grid-cols-3 gap-1.5 bg-[#141414] p-1 rounded-2xl border border-[#2A2A2A]">
                {[
                  { id: "action", label: "١. التقدم والقرار" },
                  { id: "insights", label: "٢. التحليل والرادار" },
                  { id: "tools", label: "٣. أدوات مجالك" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCampaignView(tab.id as any)}
                    className={`py-2 rounded-xl text-[11px] font-black transition-all ${
                      campaignView === tab.id
                        ? "bg-[#C4FF00] text-[#050505]"
                        : "text-[#9A9A9A] hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* 1. عداد التارجت الحي والوتيرة (يظهر في التبويب الأول) */}
              {campaignView === "action" && (
              <>
              <div className="bg-[#141414] border border-[#2E2E2E] rounded-3xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-bold text-[#9A9A9A]">
                        اليوم {detail.pace.days_elapsed} · باقي {detail.pace.days_remaining} يوم
                      </span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          statusBadgeMap[detail.pace.status_badge]?.cls || "bg-[#1D1D1D] text-white"
                        }`}
                      >
                        {statusBadgeMap[detail.pace.status_badge]?.label || "نشط"}
                      </span>
                    </div>
                    <h2 className="text-base font-black text-white">{detail.campaign.title}</h2>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleSync(false)}
                      disabled={syncing}
                      className="p-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#C4FF00]"
                      title="مزامنة الآن"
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

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5">
                    <span className="text-[#9A9A9A] block">معدلك الحالي</span>
                    <strong className="text-white font-display">{detail.pace.current_daily_rate} / يوم</strong>
                  </div>
                  <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5">
                    <span className="text-[#9A9A9A] block">المطلوب للوصول في الميعاد</span>
                    <strong className="text-[#C4FF00] font-display">{detail.pace.required_daily_rate} / يوم</strong>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <input
                    type="number"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder={`تحديث يدوي للرقم (الحالي: ${detail.pace.current})`}
                    className="clean-input flex-1 px-3 py-2 text-xs font-bold"
                  />
                  <button
                    onClick={() => handleSync(true)}
                    disabled={!manualInput || syncing}
                    className="px-3.5 py-2 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] text-[#C4FF00] text-xs font-black"
                  >
                    حفظ
                  </button>
                </div>
              </div>

              {/* 2. توصية المدرب الاستباقي + التكيّف التلقائي + خطوة النهاردة */}
              {detail.coach && (
                <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-[#C4FF00]" />
                    <h3 className="text-xs font-black text-[#C4FF00]">توصية المدرب النهاردة</h3>
                  </div>
                  <p className="text-xs font-black text-white leading-snug">{detail.coach.headline}</p>
                  <p className="text-xs text-[#9A9A9A] leading-relaxed">{detail.coach.priority_focus}</p>

                  {detail.coach.adjusted_plan && (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3 text-xs font-bold text-amber-200 leading-relaxed">
                      🔄 {detail.coach.adjusted_plan}
                    </div>
                  )}

                  {detail.coach.daily_action?.title && (
                    <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3.5 space-y-2">
                      <span className="text-[10px] font-black text-[#C4FF00] block">⚡ فكرة / مهمة النهاردة الجاهزة:</span>
                      <p className="text-xs font-black text-white">{detail.coach.daily_action.title}</p>
                      <p className="text-[11px] text-[#9A9A9A]">{detail.coach.daily_action.hook}</p>
                      <button
                        onClick={() => handleConvertAction(detail.coach.daily_action.title)}
                        className="w-full mt-1 py-2.5 rounded-xl bg-[#C4FF00] text-[#050505] text-xs font-black flex items-center justify-center gap-1.5"
                      >
                        <Target className="w-4 h-4 stroke-[2.5]" />
                        <span>أضفها لمهام النهاردة 🎯</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* 3. طبيب الفيديو الـ 48 ساعة (مع دعم المراقبة المبكرة ومستوى الثقة) */}
              {detail.insights?.latest_video_check && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HeartPulse className="w-4 h-4 text-[#C4FF00]" />
                      <h3 className="text-xs font-black text-white">
                        {detail.insights.latest_video_check.status === "early_monitoring"
                          ? "مراقبة مبكرة للفيديو الأخير"
                          : "طبيب أول 48 ساعة (آخر فيديو)"}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {detail.insights.latest_video_check.status === "early_monitoring" && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/30">
                          مراقبة مبكرة ⏳
                        </span>
                      )}
                      {detail.insights.latest_video_check.confidence && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0B0B0B] border border-[#2A2A2A] text-[#9A9A9A]">
                          {detail.insights.latest_video_check.confidence === "high"
                            ? "ثقة عالية"
                            : detail.insights.latest_video_check.confidence === "medium"
                              ? "ثقة متوسطة"
                              : "ثقة منخفضة"}
                        </span>
                      )}
                    </div>
                  </div>
                  {(detail.insights.latest_video_check.multiplier_vs_median !== undefined &&
                    detail.insights.latest_video_check.multiplier_vs_median !== null) ||
                  (detail.insights.latest_video_check.z_log !== undefined &&
                    detail.insights.latest_video_check.z_log !== null) ? (
                    <div className="flex flex-wrap gap-2 text-[10px] font-display text-[#C4FF00]">
                      {detail.insights.latest_video_check.multiplier_vs_median !== null && (
                        <span className="bg-[#0B0B0B] border border-[#242424] px-2.5 py-1 rounded-xl">
                          {detail.insights.latest_video_check.multiplier_vs_median}x مقارنة بالوسيط
                        </span>
                      )}
                      {detail.insights.latest_video_check.z_log !== null && (
                        <span className="bg-[#0B0B0B] border border-[#242424] px-2.5 py-1 rounded-xl text-white">
                          Z-Score: {detail.insights.latest_video_check.z_log}
                        </span>
                      )}
                    </div>
                  ) : null}
                  <p className="text-xs text-[#E0E0E0] leading-relaxed">
                    {detail.insights.latest_video_check.message}
                  </p>

                  {detail.insights.latest_video_check.alternative_titles?.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-bold text-[#C4FF00] block">
                        3 عناوين بديلة بتقييم CTR أعلى:
                      </span>
                      {detail.insights.latest_video_check.alternative_titles.map((alt: any, idx: number) => (
                        <div
                          key={idx}
                          className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2.5 flex items-center justify-between gap-2"
                        >
                          <span className="text-xs font-bold text-white leading-snug">{alt.title}</span>
                          <span className="text-[10px] font-black text-[#C4FF00] shrink-0 font-display">
                            {alt.score}/99
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {detail.insights.latest_video_check.suggested_action && (
                    <button
                      onClick={() => handleConvertAction(detail.insights.latest_video_check.suggested_action)}
                      className="w-full py-2 rounded-xl bg-[#1D1D1D] border border-[#C4FF00]/40 text-[#C4FF00] text-xs font-black"
                    >
                      حوّل الإجراء لمهمة في أهدافي 🎯
                    </button>
                  )}
                </div>
              )}
              </>
              )}

              {/* تبويب 2: التحليل، التطور اليومي، المنافسين، والميزانية */}
              {campaignView === "insights" && (
              <>
              {/* الرسم البياني لتطور الأرقام اليومي */}
              {snapshots.length > 0 && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-white">
                    <span className="flex items-center gap-1.5">
                      <TrendingUp className="w-4 h-4 text-[#C4FF00]" />
                      تطور الأرقام اليومي
                    </span>
                    <span className="text-[10px] text-[#9A9A9A] font-display">{snapshots.length} تسجيل</span>
                  </div>
                  <div className="flex items-end gap-1.5 h-20 bg-[#0B0B0B] border border-[#242424] rounded-2xl p-2.5">
                    {snapshots.slice(-14).map((s: any, idx: number) => {
                      const hPct = Math.max(15, Math.round((Number(s.metric_value || 0) / maxSnapVal) * 100));
                      return (
                        <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full">
                          <div
                            title={`${s.snapshot_date}: ${s.metric_value}`}
                            className="w-full rounded-t bg-[#C4FF00]"
                            style={{ height: `${hPct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 4. بصمة القناة (Topic DNA & Length Matrix) */}
              {detail.insights?.dna && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Dna className="w-4 h-4 text-[#C4FF00]" />
                      <h3 className="text-xs font-black text-white">بصمة المحتوى الأنجح في قناتك (DNA)</h3>
                    </div>
                    {detail.insights.dna.confidence && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0B0B0B] border border-[#2A2A2A] text-[#9A9A9A]">
                        {detail.insights.dna.confidence === "high"
                          ? "ثقة عالية"
                          : detail.insights.dna.confidence === "medium"
                            ? "ثقة متوسطة"
                            : "عينة صغيرة"}
                      </span>
                    )}
                  </div>
                  {detail.insights.dna.excluded_unknown_count > 0 && (
                    <p className="text-[10px] text-[#9A9A9A]">
                      تم استبعاد {detail.insights.dna.excluded_unknown_count} فيديو بصيغة غير محددة للحفاظ على دقة مقارنة الفورمات.
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2">
                      <span className="text-[9px] text-[#9A9A9A] block">أنسب مدة</span>
                      <span className="text-[11px] font-black text-[#C4FF00]">
                        {detail.insights.dna.best_length_label || "متوسط"}
                      </span>
                    </div>
                    <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2">
                      <span className="text-[9px] text-[#9A9A9A] block">أفضل يوم</span>
                      <span className="text-[11px] font-black text-white">
                        {detail.insights.dna.best_day || "—"}
                      </span>
                    </div>
                    <div className="bg-[#0B0B0B] border border-[#242424] rounded-xl p-2">
                      <span className="text-[9px] text-[#9A9A9A] block">ساعة الذروة</span>
                      <span className="text-[11px] font-black text-[#C4FF00] font-display">
                        {detail.insights.dna.peak_hour || "—"}
                      </span>
                    </div>
                  </div>

                  {detail.insights.dna.top_keywords?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {detail.insights.dna.top_keywords.map((kw: string, i: number) => (
                        <span
                          key={i}
                          className="text-[10px] font-bold bg-[#0B0B0B] border border-[#242424] text-white px-2.5 py-1 rounded-full"
                        >
                          #{kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 5. رادار فجوة المنافسين */}
              {detail.insights?.competitor_gaps?.length > 0 && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Radar className="w-4 h-4 text-[#C4FF00]" />
                    <h3 className="text-xs font-black text-white">رادار فجوة المنافسين (آخر 30 يوم)</h3>
                  </div>
                  {detail.insights.competitor_gaps.map((g: any, i: number) => (
                    <div key={i} className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 space-y-2">
                      <p className="text-xs font-bold text-white leading-snug">{g.pitch || g.title}</p>
                      <button
                        onClick={() => handleConvertAction(`فيديو حول: ${g.title}`)}
                        className="text-[11px] font-black text-[#C4FF00] hover:underline"
                      >
                        + أضفها لمهام أهدافي
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* 6. حاسبة تكلفة النمو والعائد (Creator Budget Sync) */}
              {detail.insights?.budget_sync && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-[#C4FF00]" />
                      <h3 className="text-xs font-black text-white">حاسبة تكلفة النمو</h3>
                    </div>
                    <span className="text-xs font-black text-[#C4FF00] font-display">
                      {detail.insights.budget_sync.total_expenses} ج.م
                    </span>
                  </div>
                  <p className="text-xs text-[#9A9A9A] leading-relaxed">{detail.insights.budget_sync.note}</p>
                </div>
              )}

              {snapshots.length === 0 && !detail.insights?.dna && !(detail.insights?.competitor_gaps?.length > 0) && !detail.insights?.budget_sync && (
                <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-6 text-center space-y-2">
                  <p className="text-xs font-black text-white">اضغط مزامنة (🔄) لتجميع أول بيانات تحليلية</p>
                  <p className="text-[11px] text-[#9A9A9A]">كل تحديث يومي يبني الرسم البياني وبصمة النجاح الخاصة بك.</p>
                </div>
              )}
              </>
              )}

              {/* 7. تبويب 3: أدوات مجالك المباشرة (تسليم ذكي حسب المجال) */}
              {campaignView === "tools" && (
              <>
              {detail.campaign?.domain === "content" && (
                <div className="bg-[#141414] border border-[#C4FF00]/35 rounded-3xl p-4 space-y-3">
                  <p className="text-xs font-black text-white">🎬 أدوات صانع المحتوى المرتبطة بالخطة</p>
                  <div className="grid grid-cols-3 gap-2">
                    <Link
                      href="/goals/studio?tab=research&domain=content"
                      className="py-3 px-2 rounded-2xl bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] text-[11px] font-black text-center text-white"
                    >
                      أفكار الترند ⚡
                    </Link>
                    <Link
                      href="/goals/studio?tab=channel&domain=content"
                      className="py-3 px-2 rounded-2xl bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] text-[11px] font-black text-center text-white"
                    >
                      فحص قناة 📊
                    </Link>
                    <Link
                      href="/goals/studio?tab=scorer&domain=content"
                      className="py-3 px-2 rounded-2xl bg-[#0B0B0B] border border-[#2A2A2A] hover:border-[#C4FF00] text-[11px] font-black text-center text-[#C4FF00]"
                    >
                      مقياس CTR 🎯
                    </Link>
                  </div>
                </div>
              )}

              {detail.campaign?.domain === "study" && (
                <Link
                  href="/goals/studio?tab=study&domain=study"
                  className="block bg-[#141414] border border-[#C4FF00]/35 hover:border-[#C4FF00] rounded-3xl p-5 text-center space-y-1.5 transition-colors"
                >
                  <p className="text-xs font-black text-[#C4FF00]">📚 افتح ملخص فيديوهات المذاكرة + جدول المراجعة (3/7/21)</p>
                  <p className="text-[11px] text-[#9A9A9A]">لخّص أي محاضرة وحوّلها لمهام مراجعة تلقائية</p>
                </Link>
              )}

              {(detail.campaign?.domain === "business" || detail.campaign?.domain === "finance") && (
                <Link
                  href="/expenses"
                  className="block bg-[#141414] border border-[#C4FF00]/35 hover:border-[#C4FF00] rounded-3xl p-5 text-center space-y-1.5 transition-colors"
                >
                  <p className="text-xs font-black text-[#C4FF00]">💰 إدارة مصاريف وميزانية الحملة</p>
                  <p className="text-[11px] text-[#9A9A9A]">أي مصروف تسجله في فترة الحملة بيتحسب هنا أوتوماتيك</p>
                </Link>
              )}

              {detail.campaign?.domain === "coding" && (
                <div className="bg-[#141414] border border-[#C4FF00]/35 rounded-3xl p-5 text-center space-y-2">
                  <p className="text-xs font-black text-[#C4FF00]">💻 متابعة البرمجة و GitHub</p>
                  <p className="text-[11px] text-[#9A9A9A]">يتم سحب تقدم المستودعات والـ Commits يومياً مع كل مزامنة.</p>
                  <Link href="/goals" className="inline-block mt-1 text-xs font-black text-white underline">
                    ارجع لمهام اليوم للتنفيذ
                  </Link>
                </div>
              )}
              </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
