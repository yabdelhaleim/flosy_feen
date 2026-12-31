"use client";

import { useCallback, useEffect, useState } from "react";
import { copilotApi } from "@/lib/api";
import { formatNumber } from "@/lib/formatters";
import {
  Badge,
  EmptyState,
  FormField,
  PrimaryButton,
  ProgressBar,
  RingGauge,
  SecondaryButton,
  Sheet,
  Skeleton,
} from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  HeartPulse,
  Plus,
  Radar,
  RefreshCw,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";

const DOMAINS = [
  { id: "content", label: "صناعة محتوى (يوتيوب)", defaultObj: "subscribers", placeholder: "@اسم_القناة" },
  { id: "coding", label: "برمجة", defaultObj: "commits", placeholder: "اسم حساب GitHub" },
  { id: "business", label: "بيزنس ومبيعات", defaultObj: "revenue", placeholder: "مثال: متجر إلكتروني" },
  { id: "study", label: "مذاكرة وكورسات", defaultObj: "lessons", placeholder: "اسم الكورس" },
  { id: "finance", label: "ادخار", defaultObj: "savings", placeholder: "مثال: صندوق طوارئ" },
];

const OBJECTIVES: Record<string, { id: string; label: string }[]> = {
  content: [
    { id: "subscribers", label: "زيادة المشتركين" },
    { id: "views", label: "زيادة المشاهدات" },
    { id: "engagement", label: "رفع التفاعل (%)" },
  ],
  coding: [{ id: "commits", label: "عدد التحديثات البرمجية" }],
  business: [{ id: "revenue", label: "صافي المبيعات" }],
  study: [{ id: "lessons", label: "عدد الدروس" }],
  finance: [{ id: "savings", label: "المبلغ المدخر (ج.م)" }],
};

const STATUS_MAP: Record<string, { label: string; tone: "volt" | "emerald" | "amber" | "neutral" }> = {
  completed: { label: "خلصت", tone: "volt" },
  ahead: { label: "سابق الخطة", tone: "volt" },
  on_track: { label: "على المسار", tone: "emerald" },
  behind: { label: "محتاج تسريع", tone: "amber" },
};

export function GrowthTab({
  onToast,
  initialCompetitor = "",
}: {
  onToast: (msg: string) => void;
  initialCompetitor?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [showNewSheet, setShowNewSheet] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);

  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("content");
  const [objective, setObjective] = useState("subscribers");
  const [sourceId, setSourceId] = useState("");
  const [competitor1, setCompetitor1] = useState("");
  const [competitor2, setCompetitor2] = useState("");
  const [targetGain, setTargetGain] = useState("1000");
  const [durationDays, setDurationDays] = useState("30");
  const [creating, setCreating] = useState(false);

  const loadList = useCallback(
    async (pickId?: number) => {
      try {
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
      } catch {
        onToast("تعذر تحميل خطط النمو — جرّب تاني");
      } finally {
        setLoading(false);
      }
    },
    [selectedId, onToast]
  );

  useEffect(() => {
    loadList();
  }, []);

  useEffect(() => {
    if (initialCompetitor) {
      setDomain("content");
      setObjective("subscribers");
      setCompetitor1(initialCompetitor);
      setShowNewSheet(true);
    }
  }, [initialCompetitor]);

  const handleSelect = async (id: number) => {
    setSelectedId(id);
    setLoading(true);
    try {
      const d = await copilotApi.getCampaignDetail(id);
      setDetail(d);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const competitors = [competitor1, competitor2].map((c) => c.trim()).filter(Boolean);
      const res = await copilotApi.createCampaign({
        title: title.trim(),
        domain,
        objective,
        source_identifier: sourceId.trim() || undefined,
        competitor_sources: competitors,
        target_gain: parseFloat(targetGain) || 1000,
        duration_days: parseInt(durationDays, 10) || 30,
      });
      setShowNewSheet(false);
      setTitle("");
      setSourceId("");
      setCompetitor1("");
      setCompetitor2("");
      onToast(res.message || "تم إطلاق خطة النمو");
      await loadList(res.data?.id);
    } catch (err: any) {
      onToast(err?.message || "تعذر إنشاء الخطة");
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
      onToast(res.message || "تم التحديث");
    } catch (err: any) {
      onToast(err?.message || "تعذر التحديث");
    } finally {
      setSyncing(false);
    }
  };

  const handleAddAction = async (actionTitle: string) => {
    if (!selectedId || !actionTitle) return;
    try {
      const res = await copilotApi.actionToGoal(selectedId, actionTitle);
      onToast(res.message || "اتضافت لمهام أهدافك");
    } catch (err: any) {
      onToast(err?.message || "حصل خطأ");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    await copilotApi.deleteCampaign(deleteTargetId);
    setDeleteTargetId(null);
    setSelectedId(null);
    onToast("تم حذف الخطة");
    await loadList();
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-[168px] rounded-[22px]" />
        <Skeleton className="h-[132px] rounded-[22px]" />
      </div>
    );
  }

  const pace = detail?.pace;
  const badge = pace?.status_badge
    ? STATUS_MAP[pace.status_badge] || { label: "شغالة", tone: "neutral" as const }
    : { label: "شغالة", tone: "neutral" as const };
  const snapshots = detail?.campaign?.snapshots || [];
  const maxSnapVal = Math.max(1, ...snapshots.map((s: any) => Number(s.metric_value || 0)));

  return (
    <div className="space-y-3.5">
      {/* شريط اختيار الحملة + زر خطة جديدة */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-1">
          {campaigns.map((item: any) => {
            const c = item.campaign;
            const active = c.id === selectedId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelect(c.id)}
                className={`min-h-[44px] px-3.5 rounded-full text-[13px] font-bold shrink-0 ${
                  active ? "bg-[#C4FF00] text-[#050505]" : "bg-[#141414] text-[#9A9A9A]"
                }`}
              >
                {c.title}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setShowNewSheet(true)}
          aria-label="خطة نمو جديدة"
          className="min-h-[44px] px-3.5 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[13px] font-bold flex items-center gap-1 shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>جديدة</span>
        </button>
      </div>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={<Bot className="w-9 h-9 text-[#C4FF00]" />}
          title="ابدأ أول خطة نمو"
          description="حدد هدفك (زي +1,000 مشترك في 30 يوم) وهنتابع تقدمك كل يوم."
          actionLabel="اعمل أول خطة"
          onAction={() => setShowNewSheet(true)}
        />
      ) : (
        detail && (
          <div className="space-y-3.5 animate-rise">
            {/* بطاقة التقدم المقسومة بموجة */}
            <section className="vanta-bento-tile bg-[#141414]">
              <div className="bg-[#C4FF00] text-[#050505] px-4 pt-4 pb-3 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-[#050505]/75">
                    <span>{badge.label}</span>
                    <span>·</span>
                    <span>باقي {pace.days_remaining} يوم</span>
                  </div>
                  <h2 className="text-[18px] font-bold leading-snug truncate">
                    {detail.campaign.title}
                  </h2>
                </div>
                <RingGauge
                  value={Number(pace.progress_pct || 0)}
                  max={100}
                  size={56}
                  strokeWidth={5}
                  color="#050505"
                  label={`${Math.round(Number(pace.progress_pct || 0))}%`}
                />
              </div>

              <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={18} parallax />

              <div className="p-4 pt-1 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-display tabular-nums">
                    <bdi className="text-[24px] font-bold text-[#FFFFFF]">
                      {formatNumber(pace.gained)}
                    </bdi>
                    <span className="text-[13px] text-[#9A9A9A] mr-1.5">
                      من {formatNumber(pace.target_gain)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSync(false)}
                      disabled={syncing}
                      aria-label="تحديث الأرقام"
                      className="w-[44px] h-[44px] rounded-full bg-[#1D1D1D] text-[#C4FF00] flex items-center justify-center"
                    >
                      <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(detail.campaign.id)}
                      aria-label="حذف الخطة"
                      className="w-[44px] h-[44px] rounded-full bg-[#1D1D1D] text-[#FF2357] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <ProgressBar percent={Number(pace.progress_pct || 0)} color="#C4FF00" />

                <div className="grid grid-cols-2 gap-2 text-[12px]">
                  <span className="text-[#9A9A9A]">
                    معدلك:{" "}
                    <bdi className="text-[#FFFFFF] font-bold font-display">
                      {pace.current_daily_rate}/يوم
                    </bdi>
                  </span>
                  <span className="text-[#9A9A9A] text-left">
                    المطلوب:{" "}
                    <bdi className="text-[#C4FF00] font-bold font-display">
                      {pace.required_daily_rate}/يوم
                    </bdi>
                  </span>
                </div>

                <div className="flex gap-2">
                  <input
                    type="number"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder={`تحديث يدوي (الحالي: ${pace.current})`}
                    className="clean-input flex-1 min-h-[44px] px-3 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSync(true)}
                    disabled={!manualInput || syncing}
                    className="min-h-[44px] px-4 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[13px] font-bold disabled:opacity-40"
                  >
                    حفظ
                  </button>
                </div>
              </div>
            </section>

            {/* توصية اليوم */}
            {detail.coach && (
              <section className="vanta-tonal-card p-4 space-y-3">
                <div className="flex items-center gap-2 text-[15px] font-bold text-[#C4FF00]">
                  <Zap className="w-4 h-4" />
                  <span>توصية النهاردة</span>
                </div>
                <p className="text-[15px] font-bold text-[#FFFFFF] leading-snug">
                  {detail.coach.headline}
                </p>
                <p className="text-[14px] text-[#9A9A9A] leading-relaxed">
                  {detail.coach.priority_focus}
                </p>
                {detail.coach.daily_action?.title && (
                  <PrimaryButton
                    className="rounded-full"
                    onClick={() => handleAddAction(detail.coach.daily_action.title)}
                  >
                    <Target className="w-4 h-4 stroke-[2.4]" />
                    <span>أضف «{detail.coach.daily_action.title}» لمهامي</span>
                  </PrimaryButton>
                )}
              </section>
            )}

            {/* فحص آخر فيديو */}
            {detail.insights?.latest_video_check && (
              <section className="vanta-tonal-card p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
                    <HeartPulse className="w-4 h-4 text-[#C4FF00]" />
                    <span>أداء آخر فيديو</span>
                  </span>
                  {detail.insights.latest_video_check.multiplier_vs_median !== null &&
                    detail.insights.latest_video_check.multiplier_vs_median !== undefined && (
                      <Badge tone="volt">
                        {detail.insights.latest_video_check.multiplier_vs_median}x المعتاد
                      </Badge>
                    )}
                </div>
                <p className="text-[14px] text-[#9A9A9A] leading-relaxed">
                  {detail.insights.latest_video_check.message}
                </p>
                {detail.insights.latest_video_check.suggested_action && (
                  <SecondaryButton
                    className="rounded-full"
                    onClick={() =>
                      handleAddAction(detail.insights.latest_video_check.suggested_action)
                    }
                  >
                    حوّل النصيحة لمهمة في أهدافي
                  </SecondaryButton>
                )}
              </section>
            )}

            {/* تفاصيل إضافية مطوية: تطور الأرقام + بصمة القناة + المنافسون + التكلفة */}
            <button
              type="button"
              onClick={() => setMoreOpen((prev) => !prev)}
              className="w-full min-h-[48px] px-4 rounded-[18px] bg-[#141414] text-[14px] font-semibold text-[#9A9A9A] hover:text-[#FFFFFF] flex items-center justify-between"
            >
              <span>تحليل أعمق (بصمة القناة · المنافسون · التكلفة)</span>
              {moreOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>

            {moreOpen && (
              <div className="space-y-3 animate-fadeIn">
                {snapshots.length > 0 && (
                  <section className="vanta-tonal-card p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-[14px] font-bold text-[#FFFFFF]">
                      <TrendingUp className="w-4 h-4 text-[#C4FF00]" />
                      <span>تطور الأرقام اليومي</span>
                    </div>
                    <div className="flex items-end gap-1.5 h-20 rounded-[12px] bg-[#050505] p-3">
                      {snapshots.slice(-14).map((s: any, idx: number) => {
                        const hPct = Math.max(
                          14,
                          Math.round((Number(s.metric_value || 0) / maxSnapVal) * 100)
                        );
                        return (
                          <div
                            key={idx}
                            className={`flex-1 rounded-t-[4px] ${
                              idx === Math.min(13, snapshots.length - 1)
                                ? "bg-[#C4FF00]"
                                : "bg-[#C4FF00]/45"
                            }`}
                            style={{ height: `${hPct}%` }}
                            title={`${s.snapshot_date}: ${s.metric_value}`}
                          />
                        );
                      })}
                    </div>
                  </section>
                )}

                {detail.insights?.dna && (
                  <section className="vanta-tonal-card p-4 space-y-2.5">
                    <h3 className="text-[14px] font-bold text-[#FFFFFF]">أنجح أسلوب في قناتك</h3>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-[12px] bg-[#050505] p-2.5">
                        <span className="text-[12px] text-[#9A9A9A] block">المدة</span>
                        <span className="text-[14px] font-bold text-[#C4FF00]">
                          {detail.insights.dna.best_length_label || "متوسط"}
                        </span>
                      </div>
                      <div className="rounded-[12px] bg-[#050505] p-2.5">
                        <span className="text-[12px] text-[#9A9A9A] block">اليوم</span>
                        <span className="text-[14px] font-bold text-[#FFFFFF]">
                          {detail.insights.dna.best_day || "—"}
                        </span>
                      </div>
                      <div className="rounded-[12px] bg-[#050505] p-2.5">
                        <span className="text-[12px] text-[#9A9A9A] block">الساعة</span>
                        <span className="text-[14px] font-bold text-[#C4FF00] font-display">
                          {detail.insights.dna.peak_hour || "—"}
                        </span>
                      </div>
                    </div>
                  </section>
                )}

                {detail.insights?.competitor_gaps?.length > 0 && (
                  <section className="vanta-tonal-card p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-[14px] font-bold text-[#FFFFFF]">
                      <Radar className="w-4 h-4 text-[#C4FF00]" />
                      <span>أفكار نجحت عند منافسيك</span>
                    </div>
                    {detail.insights.competitor_gaps.map((g: any, i: number) => (
                      <div key={i} className="rounded-[12px] bg-[#050505] p-3 space-y-1.5">
                        <p className="text-[14px] font-semibold text-[#FFFFFF]">{g.pitch || g.title}</p>
                        <button
                          type="button"
                          onClick={() => handleAddAction(`فيديو حول: ${g.title}`)}
                          className="min-h-[44px] text-[13px] font-bold text-[#C4FF00]"
                        >
                          + أضفها لمهام أهدافي
                        </button>
                      </div>
                    ))}
                  </section>
                )}

                {detail.insights?.budget_sync && (
                  <section className="vanta-tonal-card p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-[14px] font-bold text-[#FFFFFF]">
                        <Wallet className="w-4 h-4 text-[#C4FF00]" />
                        <span>تكلفة الخطة</span>
                      </span>
                      <Badge tone="volt">
                        {formatNumber(detail.insights.budget_sync.total_expenses)} ج.م
                      </Badge>
                    </div>
                    <p className="text-[13px] text-[#9A9A9A]">{detail.insights.budget_sync.note}</p>
                  </section>
                )}
              </div>
            )}
          </div>
        )
      )}

      {/* شيت إنشاء خطة نمو جديدة */}
      <Sheet open={showNewSheet} onClose={() => setShowNewSheet(false)} title="خطة نمو جديدة">
        <form onSubmit={handleCreate} className="space-y-3">
          <FormField label="اسم الخطة">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: +1000 مشترك في 30 يوم"
              className="w-full min-h-[48px] px-3 bg-transparent text-[15px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          <div className="grid grid-cols-2 gap-2">
            <FormField label="المجال">
              <select
                value={domain}
                onChange={(e) => {
                  const d = e.target.value;
                  setDomain(d);
                  setObjective(DOMAINS.find((x) => x.id === d)?.defaultObj || "subscribers");
                }}
                className="w-full min-h-[48px] px-2.5 bg-[#141414] text-[13px] font-bold text-[#FFFFFF] rounded-[8px] outline-none"
              >
                {DOMAINS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="الهدف">
              <select
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full min-h-[48px] px-2.5 bg-[#141414] text-[13px] font-bold text-[#FFFFFF] rounded-[8px] outline-none"
              >
                {(OBJECTIVES[domain] || []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="القناة أو الحساب (اختياري)">
            <input
              type="text"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder={DOMAINS.find((d) => d.id === domain)?.placeholder}
              className="w-full min-h-[48px] px-3 bg-transparent text-[15px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          {domain === "content" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={competitor1}
                onChange={(e) => setCompetitor1(e.target.value)}
                placeholder="@منافس1"
                dir="ltr"
                className="clean-input min-h-[44px] px-3 text-[13px]"
              />
              <input
                type="text"
                value={competitor2}
                onChange={(e) => setCompetitor2(e.target.value)}
                placeholder="@منافس2"
                dir="ltr"
                className="clean-input min-h-[44px] px-3 text-[13px]"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <FormField label="الزيادة المطلوبة">
              <input
                type="number"
                required
                min="1"
                value={targetGain}
                onChange={(e) => setTargetGain(e.target.value)}
                className="w-full min-h-[48px] px-3 bg-transparent text-[16px] font-bold text-[#C4FF00] font-display outline-none"
              />
            </FormField>
            <FormField label="المدة (أيام)">
              <input
                type="number"
                required
                min="7"
                max="365"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full min-h-[48px] px-3 bg-transparent text-[16px] font-bold text-[#FFFFFF] font-display outline-none"
              />
            </FormField>
          </div>

          <PrimaryButton type="submit" loading={creating} className="rounded-full">
            ابدأ المتابعة اليومية
          </PrimaryButton>
        </form>
      </Sheet>

      <Sheet
        open={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        title="حذف خطة النمو"
      >
        <p className="text-[15px] text-[#9A9A9A]">
          متأكد إنك عايز تحذف الخطة دي بكل أرقامها؟
        </p>
        <div className="space-y-2">
          <PrimaryButton
            onClick={handleConfirmDelete}
            className="rounded-full bg-[#FF2357] text-[#FFFFFF]"
          >
            نعم، احذف الخطة
          </PrimaryButton>
          <SecondaryButton onClick={() => setDeleteTargetId(null)} className="rounded-full">
            إلغاء
          </SecondaryButton>
        </div>
      </Sheet>
    </div>
  );
}
