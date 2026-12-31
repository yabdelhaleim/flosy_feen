"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PLATFORM_LABELS_AR,
  VIDEO_STAGES,
  VIDEO_TEMPLATES,
  createWorkspace,
  deleteWorkspace,
  evaluateVideoReadiness,
  loadWorkspaces,
  type VideoFormat,
  type VideoPlatform,
  type VideoStage,
  type VideoWorkspace,
} from "@/lib/videoWorkspace";
import { AppBar, Badge, EmptyState, RingGauge, Sheet, Toast } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { UpcomingRemindersStrip } from "@/components/vanta/UpcomingRemindersStrip";
import {
  LEAD_OPTIONS,
  addCustomReminder,
  deleteVideoReminders,
  loadReminderSettings,
  toLocalDateISO,
  type LeadMinutes,
} from "@/lib/reminders";
import {
  BellRing,
  ChevronLeft,
  Clapperboard,
  Mic,
  MicOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";

/**
 * مركز غرف الفيديوهات — مكان واحد لكل فيديو من أول الفكرة لحد بعد النشر
 */
export default function VideosHubPage() {
  const router = useRouter();
  const [rooms, setRooms] = useState<VideoWorkspace[]>([]);
  const [stageFilter, setStageFilter] = useState<"all" | VideoStage>("all");
  const [quickTitle, setQuickTitle] = useState("");
  const [listening, setListening] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [newFormat, setNewFormat] = useState<VideoFormat>("long");
  const [newPlatform, setNewPlatform] = useState<VideoPlatform>("youtube");
  const [remSheetOpen, setRemSheetOpen] = useState(false);
  const [remTitle, setRemTitle] = useState("");
  const [remDate, setRemDate] = useState(() => toLocalDateISO());
  const [remTime, setRemTime] = useState("19:00");
  const [remLead, setRemLead] = useState<LeadMinutes>(60);
  const [toast, setToast] = useState("");

  useEffect(() => {
    setRooms(loadWorkspaces());
    setRemLead(loadReminderSettings().defaultLeadMinutes);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const filtered = useMemo(() => {
    const sorted = [...rooms].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (stageFilter === "all") return sorted;
    return sorted.filter((r) => r.stage === stageFilter);
  }, [rooms, stageFilter]);

  const handleQuickCreate = (titleOverride?: string, templateId?: string) => {
    const title = (titleOverride ?? quickTitle).trim();
    if (!title && !templateId) return;
    const ws = createWorkspace({
      name: title || undefined,
      approvedTitle: title || undefined,
      format: newFormat,
      platform: newPlatform,
      templateId,
    });
    setQuickTitle("");
    setSheetOpen(false);
    router.push(`/videos/${ws.id}`);
  };

  const startVoiceQuickCapture = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast("المتصفح مش بيدعم الصوت — اكتب الفكرة هنا");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "ar-EG";
    recognition.onstart = () => setListening(true);
    recognition.onresult = (e: any) => {
      setListening(false);
      const text = e.results?.[0]?.[0]?.transcript || "";
      if (text.trim()) {
        handleQuickCreate(text.trim());
      }
    };
    recognition.onerror = () => {
      setListening(false);
      showToast("ما سمعتش الصوت كويس — جرّب تاني");
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    deleteVideoReminders(id);
    const next = deleteWorkspace(id);
    setRooms(next);
    showToast("اتمسحت غرفة الفيديو");
  };

  const handleAddCustomReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    addCustomReminder({
      title: remTitle.trim(),
      date: remDate,
      time: remTime,
      leadMinutes: remLead,
      href: "/videos",
    });
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission().catch(() => {});
    }
    setRemTitle("");
    setRemSheetOpen(false);
    showToast("اتضاف التذكير — هنفكّرك في ميعاده!");
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar
        title="الفيديوهات"
        subtitle="لكل فيديو غرفة تفكير وتنفيذ بمعايير كاملة"
        action={
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] px-3.5 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center gap-1"
          >
            <Plus className="w-4 h-4 stroke-[2.6]" />
            <span>جديد</span>
          </button>
        }
      />
      <Toast message={toast} />

      <div className="px-4 pt-3 space-y-3.5">
        {/* صندوق التقاط الفكرة السريع بالكتابة أو الصوت */}
        <section className="vanta-bento-tile bg-[#141414] animate-rise">
          <div className="bg-[#C4FF00] text-[#050505] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-bold">فكرة فيديو جديدة في دماغك؟</h2>
              <p className="text-[12px] font-semibold text-[#050505]/75">
                اكتبها أو سجّلها بصوتك وهنفتحلك غرفتها فوراً
              </p>
            </div>
            <Clapperboard className="w-6 h-6 shrink-0" />
          </div>
          <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={14} parallax />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleQuickCreate();
            }}
            className="p-3.5 pt-1 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={startVoiceQuickCapture}
              aria-label="سجّل فكرة فيديو بالصوت"
              className={`min-w-[46px] min-h-[46px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
                listening
                  ? "bg-[#FF2357] text-[#FFFFFF] animate-pulse"
                  : "bg-[#1D1D1D] text-[#C4FF00] border border-[#2A2A2A]"
              }`}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={listening ? "بتسمع دلوقتي..." : "مثال: إزاي بدأت قناتي من الصفر"}
              className="clean-input flex-1 min-h-[46px] px-3.5 text-[14px]"
            />
            <button
              type="submit"
              disabled={!quickTitle.trim()}
              className="min-h-[46px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold disabled:bg-[#2A2A2A] disabled:text-[#666666] shrink-0"
            >
              ابدأ
            </button>
          </form>
        </section>

        {/* شريط التذكيرات ومواعيد الفيديوهات */}
        <UpcomingRemindersStrip maxItems={3} onAddNew={() => setRemSheetOpen(true)} />

        {/* اختصارات الأدوات المكملة (حلقة وصل بدون زحمة) */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            href="/channel?tab=ideas"
            className="vanta-bento-tile bg-[#141414] px-3.5 py-3 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <span className="text-[13px] font-bold text-[#FFFFFF] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#C4FF00]" />
                <span>أفكار جاهزة</span>
              </span>
              <span className="text-[12px] text-[#9A9A9A] block truncate">بحث بالترند والطلب</span>
            </div>
            <ChevronLeft className="w-4 h-4 text-[#C4FF00] shrink-0" />
          </Link>

          <Link
            href="/channel?tab=checker&mode=title"
            className="vanta-bento-tile bg-[#141414] px-3.5 py-3 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <span className="text-[13px] font-bold text-[#FFFFFF] flex items-center gap-1.5">
                <Search className="w-4 h-4 text-[#C4FF00]" />
                <span>فحص عنوان أو قناة</span>
              </span>
              <span className="text-[12px] text-[#9A9A9A] block truncate">قبل ما تصوّر</span>
            </div>
            <ChevronLeft className="w-4 h-4 text-[#C4FF00] shrink-0" />
          </Link>
        </div>

        {/* فلاتر المراحل */}
        {rooms.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setStageFilter("all")}
              className={`min-h-[44px] px-4 rounded-full text-[13px] font-bold shrink-0 ${
                stageFilter === "all"
                  ? "bg-[#C4FF00] text-[#050505]"
                  : "bg-[#141414] text-[#9A9A9A]"
              }`}
            >
              الكل ({rooms.length})
            </button>
            {VIDEO_STAGES.map((st) => {
              const count = rooms.filter((r) => r.stage === st.id).length;
              if (count === 0) return null;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStageFilter(st.id)}
                  className={`min-h-[44px] px-3.5 rounded-full text-[13px] font-bold shrink-0 ${
                    stageFilter === st.id
                      ? "bg-[#C4FF00] text-[#050505]"
                      : "bg-[#141414] text-[#9A9A9A]"
                  }`}
                >
                  {st.label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* قائمة غرف الفيديوهات */}
        {filtered.length === 0 ? (
          <div className="space-y-3.5">
            <EmptyState
              icon={<Clapperboard className="w-8 h-8" />}
              title="لسه معندكش غرفة فيديو"
              description="اكتب فكرة فوق أو اختار قالب جاهز تحت — وهنجمعلك فيه العنوان والمقدمة والسكريبت ومعايير النجاح."
            />

            <div className="space-y-2">
              <h3 className="text-[14px] font-bold text-[#9A9A9A] px-1">ابدأ بقالب فيديو ناجح</h3>
              <div className="grid grid-cols-2 gap-2.5">
                {VIDEO_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleQuickCreate(undefined, tpl.id)}
                    className="vanta-bento-tile bg-[#141414] text-right p-3.5 space-y-1.5"
                  >
                    <Badge tone={tpl.format === "short" ? "volt" : "neutral"}>
                      {tpl.format === "short" ? "قصير" : "طويل"}
                    </Badge>
                    <p className="text-[15px] font-bold text-[#FFFFFF]">{tpl.label}</p>
                    <p className="text-[12px] text-[#9A9A9A] leading-snug">{tpl.subtitle}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((room) => {
              const r = evaluateVideoReadiness(room);
              const stageObj = VIDEO_STAGES.find((s) => s.id === room.stage);
              const ringColor =
                r.total >= 85
                  ? "#C4FF00"
                  : r.total >= 65
                    ? "#00BB7F"
                    : r.total >= 40
                      ? "#F99C00"
                      : "#9A9A9A";
              return (
                <Link
                  key={room.id}
                  href={`/videos/${room.id}`}
                  className="block vanta-bento-tile bg-[#141414] animate-rise"
                >
                  <div className="p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge tone="volt">{stageObj?.label || "فكرة"}</Badge>
                        <Badge tone="neutral">{room.format === "short" ? "قصير" : "طويل"}</Badge>
                        {room.schedule?.enabled && (
                          <Badge tone="emerald">
                            <BellRing className="w-3 h-3" /> {room.schedule.date.slice(5)}
                          </Badge>
                        )}
                        <span className="text-[12px] text-[#9A9A9A]">
                          {PLATFORM_LABELS_AR[room.platform]}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-bold text-[#FFFFFF] leading-snug line-clamp-2">
                        {room.approvedTitle || room.name}
                      </h3>
                      <p className="text-[12px] text-[#9A9A9A] truncate">
                        الناقص: {r.nextMissingTip}
                      </p>
                    </div>

                    <div className="flex flex-col items-center gap-1 shrink-0">
                      <RingGauge
                        value={r.total}
                        max={100}
                        size={52}
                        strokeWidth={5}
                        color={ringColor}
                        label={`${r.total}`}
                      />
                      <button
                        type="button"
                        aria-label="حذف غرفة الفيديو"
                        onClick={(e) => handleDelete(e, room.id)}
                        className="min-w-[44px] min-h-[32px] flex items-center justify-center text-[#666666] hover:text-[#FF2357]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* نافذة إنشاء فيديو جديد مع اختيار القالب والمنصة */}
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="غرفة فيديو جديدة">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#9A9A9A] block">النوع</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["long", "فيديو طويل"],
                  ["short", "قصير (شورتس / ريلز)"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setNewFormat(id)}
                  className={`min-h-[44px] rounded-full text-[13px] font-bold ${
                    newFormat === id ? "bg-[#C4FF00] text-[#050505]" : "bg-[#141414] text-[#9A9A9A]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#9A9A9A] block">المنصة</label>
            <div className="grid grid-cols-3 gap-2">
              {(["youtube", "instagram", "facebook"] as VideoPlatform[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setNewPlatform(p)}
                  className={`min-h-[44px] rounded-full text-[13px] font-bold ${
                    newPlatform === p ? "bg-[#C4FF00] text-[#050505]" : "bg-[#141414] text-[#9A9A9A]"
                  }`}
                >
                  {PLATFORM_LABELS_AR[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[12px] font-semibold text-[#9A9A9A] block">
              اختار قالب جاهز (معايير مدمجة)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {VIDEO_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleQuickCreate(undefined, tpl.id)}
                  className="rounded-[14px] bg-[#141414] border border-[#2A2A2A] p-3 text-right space-y-1 hover:border-[#C4FF00]"
                >
                  <p className="text-[14px] font-bold text-[#FFFFFF]">{tpl.label}</p>
                  <p className="text-[12px] text-[#9A9A9A]">{tpl.subtitle}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </Sheet>

      {/* نافذة إضافة تذكير جديد سريع */}
      <Sheet open={remSheetOpen} onClose={() => setRemSheetOpen(false)} title="تذكير ميعاد فيديو">
        <form onSubmit={handleAddCustomReminder} className="space-y-3">
          <div className="space-y-1">
            <label className="text-[12px] text-[#9A9A9A] block">عايز أفكّرك بإيه؟</label>
            <input
              type="text"
              required
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              placeholder="مثال: تصوير حلقة مراجعة الكاميرا"
              className="clean-input w-full min-h-[46px] px-3 text-[14px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <label className="text-[12px] text-[#9A9A9A] block">اليوم</label>
              <input
                type="date"
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
                className="clean-input w-full min-h-[44px] px-3 text-[13px] font-display"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[#9A9A9A] block">الساعة</label>
              <input
                type="time"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
                className="clean-input w-full min-h-[44px] px-3 text-[13px] font-display"
              />
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {LEAD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRemLead(opt.value)}
                className={`min-h-[44px] px-1 rounded-full text-[12px] font-bold ${
                  remLead === opt.value
                    ? "bg-[#C4FF00] text-[#050505]"
                    : "bg-[#141414] text-[#9A9A9A]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-full bg-[#C4FF00] text-[#050505] text-[14px] font-bold"
          >
            احفظ التذكير
          </button>
        </form>
      </Sheet>
    </div>
  );
}
