"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { copilotApi, getUser } from "@/lib/api";
import { formatNumber } from "@/lib/formatters";
import GrowthWorkspaceNav from "@/components/GrowthWorkspaceNav";
import {
  AppBar,
  Badge,
  Card,
  EmptyState,
  FormField,
  MetricTile,
  PrimaryButton,
  ProgressBar,
  RingGauge,
  SectionHeader,
  SegmentedControl,
  Sheet,
  Skeleton,
  Toast,
} from "@/components/ui";
import {
  BarChart2,
  BookOpen,
  Bot,
  BrainCircuit,
  Dna,
  HeartPulse,
  Plus,
  Radar,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Video,
  Wallet,
  Zap,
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
    { id: "subscribers", label: "زيادة المشتركين" },
    { id: "views", label: "زيادة المشاهدات" },
    { id: "engagement", label: "رفع التفاعل (%)" },
  ],
  coding: [{ id: "commits", label: "عدد الـ Commits" }],
  business: [{ id: "revenue", label: "صافي المبيعات / العملاء" }],
  study: [{ id: "lessons", label: "عدد الدروس / الساعات" }],
  finance: [{ id: "savings", label: "المبلغ المدخر (ج.م)" }],
};

const STATUS_BADGE_MAP: Record<string, { label: string; tone: "volt" | "emerald" | "amber" | "neutral" }> = {
  completed: { label: "مكتمل", tone: "volt" },
  ahead: { label: "سابق الخطة", tone: "volt" },
  on_track: { label: "على المسار", tone: "emerald" },
  behind: { label: "محتاج تسريع", tone: "amber" },
};

const CONFIDENCE_LABELS: Record<string, { label: string; tone: "emerald" | "sky" | "neutral" }> = {
  high: { label: "ثقة عالية", tone: "emerald" },
  medium: { label: "ثقة متوسطة", tone: "sky" },
  low: { label: "عينة صغيرة", tone: "neutral" },
};

export default function GrowthCopilotPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [showNewSheet, setShowNewSheet] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  }, []);

  const loadList = useCallback(
    async (pickId?: number) => {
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
    },
    [router, selectedId]
  );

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
      const competitors = [competitor1, competitor2, competitor3].map((c) => c.trim()).filter(Boolean);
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
      setCompetitor3("");
      showToast(res.message || "تم إطلاق خطة النمو");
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
      showToast(res.message || "تم التحديث بنجاح");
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
      showToast(res.message || "تمت الإضافة لمهام أهدافي");
    } catch (err: any) {
      showToast(err?.message || "حدث خطأ");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    await copilotApi.deleteCampaign(deleteTargetId);
    setDeleteTargetId(null);
    setSelectedId(null);
    showToast("تم حذف الخطة");
    await loadList();
  };

  const currentDomainMeta = DOMAINS.find((d) => d.id === domain) || DOMAINS[0];
  const snapshots = detail?.campaign?.snapshots || [];
  const maxSnapVal = Math.max(1, ...snapshots.map((s: any) => Number(s.metric_value || 0)));
  const minSnapVal = snapshots.length
    ? Math.min(...snapshots.map((s: any) => Number(s.metric_value || 0)))
    : 0;
  const paceBadge = detail?.pace?.status_badge
    ? STATUS_BADGE_MAP[detail.pace.status_badge] || { label: "نشط", tone: "neutral" as const }
    : { label: "نشط", tone: "neutral" as const };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar
        title="مدير النمو"
        subtitle="متابعة التارجت · تشخيص الفيديو · رادار المنافسين"
        action={
          <button
            type="button"
            onClick={() => setShowNewSheet(true)}
            className="h-[36px] px-3 rounded-[10px] bg-[#C4FF00] hover:bg-[#D4FF33] text-[#050505] text-[12px] font-black flex items-center gap-1 transition-colors"
          >
            <Plus className="w-4 h-4 stroke-[2.75]" />
            <span>خطة</span>
          </button>
        }
      />

      <Toast message={toast} />

      <div className="p-4 space-y-4">
        {/* مبدل واحد موحد */}
        <GrowthWorkspaceNav activeDomain={detail?.campaign?.domain || null} />

        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[190px] w-full" />
            <Skeleton className="h-[140px] w-full" />
          </div>
        ) : campaigns.length === 0 ? (
          <EmptyState
            icon={<Bot className="w-10 h-10 text-[#C4FF00]" />}
            title="ابدأ أول خطة نمو ذكية"
            description="حدد التارجت (مثلاً +1,000 مشترك أو 50 Commit أو 10,000 ج.م مبيعات) والمنافسين، وVANTA هيتابع الأرقام يومياً ويطلعلك خطة عمل واضحة."
            actionLabel="أنشئ أول خطة"
            onAction={() => setShowNewSheet(true)}
          />
        ) : (
          <div className="space-y-4">
            {/* اختيار الحملة */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {campaigns.map((item: any) => {
                const c = item.campaign;
                const active = c.id === selectedId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCampaign(c.id)}
                    className={`min-h-[36px] px-3.5 rounded-[999px] text-[12px] font-bold border shrink-0 transition-colors ${
                      active
                        ? "bg-[#1D1D1D] text-[#C4FF00] border-[#C4FF00]"
                        : "bg-[#111111] text-[#9A9A9A] border-[#262626] hover:text-[#FFFFFF]"
                    }`}
                  >
                    {c.title}
                  </button>
                );
              })}
            </div>

            {detail && (
              <div className="space-y-4">
                <SegmentedControl
                  value={campaignView}
                  onChange={setCampaignView}
                  options={[
                    { value: "action", label: "التقدم والقرار" },
                    { value: "insights", label: "التحليل والرادار" },
                    { value: "tools", label: "أدوات مجالك" },
                  ]}
                />

                {/* 1. التقدم والقرار */}
                {campaignView === "action" && (
                  <div className="space-y-4 animate-rise">
                    <section className="vanta-hero-card p-4 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={paceBadge.tone}>{paceBadge.label}</Badge>
                            <span className="text-[11px] font-semibold text-[#9A9A9A]">
                              يوم <bdi>{detail.pace.days_elapsed}</bdi> · متبقي{" "}
                              <bdi>{detail.pace.days_remaining}</bdi> يوم
                            </span>
                          </div>
                          <h2 className="text-[16px] font-bold text-[#FFFFFF] leading-snug">
                            {detail.campaign.title}
                          </h2>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSync(false)}
                            disabled={syncing}
                            aria-label="مزامنة الآن"
                            className="w-9 h-9 rounded-[10px] bg-[#1A1A1A] border border-[#2E2E2E] hover:border-[#C4FF00]/60 text-[#C4FF00] flex items-center justify-center transition-colors"
                          >
                            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetId(detail.campaign.id)}
                            aria-label="حذف الخطة"
                            className="w-9 h-9 rounded-[10px] bg-[#1A1A1A] border border-[#2E2E2E] hover:border-[#FF2357]/60 text-[#FB7185] flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <span className="text-[11px] font-semibold text-[#9A9A9A] block">
                            المحقق من التارجت
                          </span>
                          <div className="flex items-baseline gap-1.5 font-display tabular-nums">
                            <bdi className="text-[28px] font-black text-[#FFFFFF] leading-none">
                              {formatNumber(detail.pace.gained)}
                            </bdi>
                            <span className="text-[13px] font-semibold text-[#8A8A8A]">
                              / {formatNumber(detail.pace.target_gain)}
                            </span>
                          </div>
                        </div>

                        <RingGauge
                          value={Number(detail.pace.progress_pct || 0)}
                          max={100}
                          size={66}
                          strokeWidth={6}
                          color="#C4FF00"
                          label={`${Math.round(Number(detail.pace.progress_pct || 0))}%`}
                        />
                      </div>

                      <ProgressBar percent={Number(detail.pace.progress_pct || 0)} color="#C4FF00" />

                      <div className="grid grid-cols-2 gap-2">
                        <MetricTile
                          label="معدلك الحالي"
                          value={`${detail.pace.current_daily_rate} / يوم`}
                        />
                        <MetricTile
                          label="المطلوب في الميعاد"
                          value={`${detail.pace.required_daily_rate} / يوم`}
                          accent
                        />
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={manualInput}
                          onChange={(e) => setManualInput(e.target.value)}
                          placeholder={`تحديث يدوي (الحالي: ${detail.pace.current})`}
                          className="clean-input flex-1 h-[42px] px-3 text-[12px] font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => handleSync(true)}
                          disabled={!manualInput || syncing}
                          className="h-[42px] px-4 rounded-[12px] bg-[#1D1D1D] border border-[#323232] hover:border-[#C4FF00]/60 text-[12px] font-bold text-[#C4FF00] disabled:opacity-40 transition-colors"
                        >
                          حفظ
                        </button>
                      </div>
                    </section>

                    {/* المدرب الاستباقي */}
                    {detail.coach && (
                      <Card className="space-y-3 border-[#C4FF00]/30">
                        <SectionHeader
                          icon={<Zap className="w-4 h-4" />}
                          title="توصية المدرب النهاردة"
                          subtitle="مبنية على وتيرة تقدمك مقارنة بالتارجت"
                        />
                        <p className="text-[14px] font-bold text-[#FFFFFF] leading-snug">
                          {detail.coach.headline}
                        </p>
                        <p className="text-[12px] font-medium text-[#BDBDBD] leading-relaxed">
                          {detail.coach.priority_focus}
                        </p>

                        {detail.coach.adjusted_plan && (
                          <div className="rounded-[12px] bg-[#F99C00]/12 border border-[#F99C00]/30 p-3 text-[12px] font-semibold text-[#FDE68A] leading-relaxed">
                            {detail.coach.adjusted_plan}
                          </div>
                        )}

                        {detail.coach.daily_action?.title && (
                          <div className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3.5 space-y-2.5">
                            <Badge tone="volt">مهمة اليوم الجاهزة</Badge>
                            <p className="text-[13px] font-bold text-[#FFFFFF]">
                              {detail.coach.daily_action.title}
                            </p>
                            {detail.coach.daily_action.hook && (
                              <p className="text-[12px] text-[#9A9A9A] leading-relaxed">
                                {detail.coach.daily_action.hook}
                              </p>
                            )}
                            <PrimaryButton
                              onClick={() => handleConvertAction(detail.coach.daily_action.title)}
                            >
                              <Target className="w-4 h-4 stroke-[2.5]" />
                              <span>أضفها لمهام النهاردة</span>
                            </PrimaryButton>
                          </div>
                        )}
                      </Card>
                    )}

                    {/* طبيب أول 48 ساعة / مراقبة مبكرة */}
                    {detail.insights?.latest_video_check && (() => {
                      const check = detail.insights.latest_video_check;
                      const conf = check.confidence ? CONFIDENCE_LABELS[check.confidence] : null;
                      return (
                        <Card className="space-y-3">
                          <SectionHeader
                            icon={<HeartPulse className="w-4 h-4" />}
                            title={
                              check.status === "early_monitoring"
                                ? "مراقبة مبكرة للفيديو الأخير"
                                : "تشخيص أول 48 ساعة"
                            }
                            action={
                              <div className="flex items-center gap-1.5">
                                {check.status === "early_monitoring" && (
                                  <Badge tone="sky">مبكرة</Badge>
                                )}
                                {conf && <Badge tone={conf.tone}>{conf.label}</Badge>}
                              </div>
                            }
                          />

                          {(check.multiplier_vs_median !== null &&
                            check.multiplier_vs_median !== undefined) ||
                          (check.z_log !== null && check.z_log !== undefined) ? (
                            <div className="grid grid-cols-2 gap-2">
                              {check.multiplier_vs_median !== null &&
                                check.multiplier_vs_median !== undefined && (
                                  <MetricTile
                                    label="مقارنة بالوسيط"
                                    value={`${check.multiplier_vs_median}x`}
                                    accent
                                  />
                                )}
                              {check.z_log !== null && check.z_log !== undefined && (
                                <MetricTile label="Z-Score" value={String(check.z_log)} />
                              )}
                            </div>
                          ) : null}

                          <p className="text-[12px] font-medium text-[#E0E0E0] leading-relaxed">
                            {check.message}
                          </p>

                          {check.alternative_titles?.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[11px] font-bold text-[#C4FF00] block">
                                عناوين بديلة بتقييم CTR أعلى
                              </span>
                              {check.alternative_titles.map((alt: any, idx: number) => (
                                <div
                                  key={idx}
                                  className="rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2.5 flex items-center justify-between gap-2"
                                >
                                  <span className="text-[12px] font-semibold text-[#FFFFFF] leading-snug">
                                    {alt.title}
                                  </span>
                                  <Badge tone="volt" className="font-display">
                                    {alt.score}/99
                                  </Badge>
                                </div>
                              ))}
                            </div>
                          )}

                          {check.suggested_action && (
                            <button
                              type="button"
                              onClick={() => handleConvertAction(check.suggested_action)}
                              className="w-full min-h-[42px] rounded-[10px] bg-[#1D1D1D] border border-[#C4FF00]/40 hover:border-[#C4FF00] text-[#C4FF00] text-[12px] font-bold transition-colors"
                            >
                              حوّل الإجراء لمهمة في أهدافي
                            </button>
                          )}
                        </Card>
                      );
                    })()}
                  </div>
                )}

                {/* 2. التحليل والرادار */}
                {campaignView === "insights" && (
                  <div className="space-y-4 animate-rise">
                    {snapshots.length > 0 && (
                      <Card className="space-y-3">
                        <SectionHeader
                          icon={<TrendingUp className="w-4 h-4" />}
                          title="تطور الأرقام اليومي"
                          subtitle={`من ${formatNumber(minSnapVal)} إلى ${formatNumber(maxSnapVal)}`}
                          action={<Badge tone="neutral">{snapshots.length} قراءة</Badge>}
                        />
                        <div className="flex items-end gap-1.5 h-24 rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3">
                          {snapshots.slice(-14).map((s: any, idx: number) => {
                            const hPct = Math.max(
                              16,
                              Math.round((Number(s.metric_value || 0) / maxSnapVal) * 100)
                            );
                            const isLast = idx === Math.min(13, snapshots.length - 1);
                            return (
                              <div
                                key={idx}
                                className="flex-1 flex flex-col items-center justify-end h-full"
                                title={`${s.snapshot_date}: ${s.metric_value}`}
                              >
                                <div
                                  className={`w-full rounded-t-[4px] transition-all duration-300 ${
                                    isLast ? "bg-[#C4FF00]" : "bg-[#C4FF00]/55"
                                  }`}
                                  style={{ height: `${hPct}%` }}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </Card>
                    )}

                    {/* بصمة المحتوى غير المنحازة (Channel DNA) */}
                    {detail.insights?.dna && (() => {
                      const dna = detail.insights.dna;
                      const conf = dna.confidence ? CONFIDENCE_LABELS[dna.confidence] : null;
                      return (
                        <Card className="space-y-3">
                          <SectionHeader
                            icon={<Dna className="w-4 h-4" />}
                            title="بصمة المحتوى الأنجح (DNA)"
                            subtitle="مستخرجة من أداء منشوراتك الفعلية"
                            action={conf ? <Badge tone={conf.tone}>{conf.label}</Badge> : null}
                          />

                          {dna.excluded_unknown_count > 0 && (
                            <p className="text-[11px] font-semibold text-[#9A9A9A] rounded-[10px] bg-[#0B0B0B] border border-[#242424] px-3 py-2">
                              تم استبعاد <bdi>{dna.excluded_unknown_count}</bdi> فيديو بصيغة غير محددة
                              لضمان مقارنة عادلة بين الشورتس والطويل.
                            </p>
                          )}

                          <div className="grid grid-cols-3 gap-2">
                            <MetricTile
                              label="أنسب مدة"
                              value={dna.best_length_label || "متوسط"}
                              accent
                            />
                            <MetricTile label="أفضل يوم" value={dna.best_day || "—"} />
                            <MetricTile label="ساعة الذروة" value={dna.peak_hour || "—"} accent />
                          </div>

                          {dna.top_keywords?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {dna.top_keywords.map((kw: string, i: number) => (
                                <Badge key={i} tone="neutral">
                                  #{kw}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </Card>
                      );
                    })()}

                    {/* رادار فجوة المنافسين */}
                    {detail.insights?.competitor_gaps?.length > 0 && (
                      <Card className="space-y-3">
                        <SectionHeader
                          icon={<Radar className="w-4 h-4" />}
                          title="رادار فجوة المنافسين"
                          subtitle="مواضيع نجحت عند منافسيك آخر 30 يوم ولم تغطِّها بعد"
                        />
                        <div className="space-y-2">
                          {detail.insights.competitor_gaps.map((g: any, i: number) => (
                            <div
                              key={i}
                              className="rounded-[12px] bg-[#0B0B0B] border border-[#242424] p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-[13px] font-bold text-[#FFFFFF] leading-snug">
                                  {g.pitch || g.title}
                                </p>
                                {g.multiplier && (
                                  <Badge tone="volt" className="font-display">
                                    {g.multiplier}x
                                  </Badge>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleConvertAction(`فيديو حول: ${g.title}`)}
                                className="text-[12px] font-bold text-[#C4FF00] hover:underline flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>أضفها لمهام أهدافي</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </Card>
                    )}

                    {/* حاسبة تكلفة النمو */}
                    {detail.insights?.budget_sync && (
                      <Card className="space-y-2.5">
                        <SectionHeader
                          icon={<Wallet className="w-4 h-4" />}
                          title="حاسبة تكلفة النمو"
                          subtitle="مرتبطة تلقائياً بمصاريفك في فترة الحملة"
                          action={
                            <Badge tone="volt" className="font-display">
                              {formatNumber(detail.insights.budget_sync.total_expenses)} ج.م
                            </Badge>
                          }
                        />
                        <p className="text-[12px] font-medium text-[#BDBDBD] leading-relaxed">
                          {detail.insights.budget_sync.note}
                        </p>
                      </Card>
                    )}

                    {snapshots.length === 0 &&
                      !detail.insights?.dna &&
                      !(detail.insights?.competitor_gaps?.length > 0) &&
                      !detail.insights?.budget_sync && (
                        <EmptyState
                          icon={<RefreshCw className="w-8 h-8" />}
                          title="لسه مفيش بيانات تحليلية كفاية"
                          description="اضغط مزامنة لتجميع أول قراءة وبناء الرسم البياني وبصمة قناتك."
                          actionLabel="مزامنة الآن"
                          onAction={() => handleSync(false)}
                        />
                      )}
                  </div>
                )}

                {/* 3. أدوات مجالك */}
                {campaignView === "tools" && (
                  <div className="space-y-2.5 animate-rise">
                    {detail.campaign?.domain === "content" && (
                      <>
                        <Link
                          href="/goals/studio?tab=intelligence"
                          className="block vanta-hero-card p-4 transition-transform active:scale-[0.99]"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-[12px] bg-[#C4FF00]/15 text-[#C4FF00] flex items-center justify-center shrink-0">
                              <BrainCircuit className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-[14px] font-bold text-[#FFFFFF]">
                                مركز ذكاء القناة
                              </p>
                              <p className="text-[11px] font-semibold text-[#9A9A9A] mt-0.5">
                                تحليلات CTR وAVD، مقارنة المنصات، التوقعات، والبراندات
                              </p>
                            </div>
                          </div>
                        </Link>
                        <div className="grid grid-cols-3 gap-2">
                          <Link
                            href="/goals/studio?tab=research&domain=content"
                            className="vanta-surface-card hover:border-[#C4FF00]/60 p-3 flex flex-col items-center gap-2 text-center transition-colors"
                          >
                            <Sparkles className="w-5 h-5 text-[#C4FF00]" />
                            <span className="text-[12px] font-bold text-[#FFFFFF]">خطط المحتوى</span>
                          </Link>
                          <Link
                            href="/goals/studio?tab=channel&domain=content"
                            className="vanta-surface-card hover:border-[#C4FF00]/60 p-3 flex flex-col items-center gap-2 text-center transition-colors"
                          >
                            <Video className="w-5 h-5 text-[#38BDF8]" />
                            <span className="text-[12px] font-bold text-[#FFFFFF]">فحص قناة</span>
                          </Link>
                          <Link
                            href="/goals/studio?tab=scorer&domain=content"
                            className="vanta-surface-card hover:border-[#C4FF00]/60 p-3 flex flex-col items-center gap-2 text-center transition-colors"
                          >
                            <BarChart2 className="w-5 h-5 text-[#34D399]" />
                            <span className="text-[12px] font-bold text-[#FFFFFF]">مقياس CTR</span>
                          </Link>
                        </div>
                      </>
                    )}

                    {detail.campaign?.domain === "study" && (
                      <Link
                        href="/goals/studio?tab=study&domain=study"
                        className="block vanta-hero-card p-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-[12px] bg-[#C4FF00]/15 text-[#C4FF00] flex items-center justify-center shrink-0">
                            <BookOpen className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-[14px] font-bold text-[#FFFFFF]">
                              ملخص دروس المذاكرة + المراجعة (3/7/21)
                            </p>
                            <p className="text-[11px] font-semibold text-[#9A9A9A] mt-0.5">
                              لخّص أي محاضرة وحوّلها لمهام مراجعة تلقائية
                            </p>
                          </div>
                        </div>
                      </Link>
                    )}

                    {(detail.campaign?.domain === "business" ||
                      detail.campaign?.domain === "finance") && (
                      <Link href="/expenses" className="block vanta-hero-card p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-[12px] bg-[#C4FF00]/15 text-[#C4FF00] flex items-center justify-center shrink-0">
                            <Wallet className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-[14px] font-bold text-[#FFFFFF]">
                              إدارة مصاريف وميزانية الحملة
                            </p>
                            <p className="text-[11px] font-semibold text-[#9A9A9A] mt-0.5">
                              أي مصروف تسجله في فترة الحملة بيتحسب هنا تلقائياً
                            </p>
                          </div>
                        </div>
                      </Link>
                    )}

                    {detail.campaign?.domain === "coding" && (
                      <Card className="text-center space-y-2 py-5">
                        <p className="text-[14px] font-bold text-[#C4FF00]">
                          متابعة البرمجة و GitHub
                        </p>
                        <p className="text-[12px] text-[#9A9A9A]">
                          يتم سحب تقدم المستودعات والـ Commits مع كل مزامنة.
                        </p>
                        <Link
                          href="/plan"
                          className="inline-block text-[12px] font-bold text-[#FFFFFF] underline pt-1"
                        >
                          ارجع لمهام اليوم للتنفيذ
                        </Link>
                      </Card>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Sheet لإطلاق خطة نمو جديدة */}
      <Sheet
        open={showNewSheet}
        onClose={() => setShowNewSheet(false)}
        title="إطلاق خطة نمو جديدة"
      >
        <form onSubmit={handleCreateCampaign} className="space-y-3">
          <FormField label="اسم الخطة">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً: +1000 مشترك في 30 يوم"
              className="w-full h-[46px] px-3 bg-transparent text-[13px] text-[#FFFFFF] outline-none"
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
                className="w-full h-[44px] px-2.5 bg-[#141414] text-[12px] font-bold text-[#FFFFFF] outline-none rounded-[8px]"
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
                className="w-full h-[44px] px-2.5 bg-[#141414] text-[12px] font-bold text-[#FFFFFF] outline-none rounded-[8px]"
              >
                {(OBJECTIVES[domain] || []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField label="المصدر التلقائي (اختياري)">
            <input
              type="text"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              placeholder={currentDomainMeta.placeholder}
              className="w-full h-[44px] px-3 bg-transparent text-[13px] text-[#FFFFFF] outline-none"
            />
          </FormField>

          {domain === "content" && (
            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-[#9A9A9A]">
                قنوات منافسين لرادار الفجوات (حتى 3 — اختياري)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="text"
                  value={competitor1}
                  onChange={(e) => setCompetitor1(e.target.value)}
                  placeholder="@منافس1"
                  className="clean-input h-[40px] px-2.5 text-[11px] font-semibold"
                  dir="ltr"
                />
                <input
                  type="text"
                  value={competitor2}
                  onChange={(e) => setCompetitor2(e.target.value)}
                  placeholder="@منافس2"
                  className="clean-input h-[40px] px-2.5 text-[11px] font-semibold"
                  dir="ltr"
                />
                <input
                  type="text"
                  value={competitor3}
                  onChange={(e) => setCompetitor3(e.target.value)}
                  placeholder="@منافس3"
                  className="clean-input h-[40px] px-2.5 text-[11px] font-semibold"
                  dir="ltr"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <FormField label="التارجت المطلوب زيادته">
              <input
                type="number"
                required
                min="1"
                value={targetGain}
                onChange={(e) => setTargetGain(e.target.value)}
                className="w-full h-[44px] px-3 bg-transparent text-[14px] font-black text-[#C4FF00] font-display outline-none"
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
                className="w-full h-[44px] px-3 bg-transparent text-[14px] font-black text-[#FFFFFF] font-display outline-none"
              />
            </FormField>
          </div>

          <PrimaryButton type="submit" loading={creating}>
            ابدأ المتابعة اليومية
          </PrimaryButton>
        </form>
      </Sheet>

      {/* تأكيد حذف الخطة */}
      <Sheet
        open={deleteTargetId !== null}
        onClose={() => setDeleteTargetId(null)}
        title="حذف خطة النمو"
      >
        <p className="text-[13px] text-[#9A9A9A]">
          هل أنت متأكد إنك عايز تحذف الخطة دي بكل قراءاتها اليومية؟
        </p>
        <div className="space-y-2">
          <PrimaryButton
            onClick={handleConfirmDelete}
            className="bg-[#FF2357] hover:bg-[#FF2357]/90 text-[#FFFFFF]"
          >
            نعم، احذف الخطة
          </PrimaryButton>
          <button
            type="button"
            onClick={() => setDeleteTargetId(null)}
            className="w-full h-[46px] rounded-[12px] border border-[#3A3A3A] text-[13px] font-bold text-[#FFFFFF]"
          >
            إلغاء
          </button>
        </div>
      </Sheet>
    </div>
  );
}
