"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { studioApi } from "@/lib/api";
import {
  VIDEO_STAGES,
  deleteWorkspace,
  evaluateVideoReadiness,
  getWorkspaceById,
  upsertWorkspace,
  type VideoTitleVariant,
  type VideoWorkspace,
} from "@/lib/videoWorkspace";
import { RingGauge, Sheet, Toast } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { BrainstormTab } from "@/components/vanta/videos/BrainstormTab";
import { StandardsTab } from "@/components/vanta/videos/StandardsTab";
import { FilmingModeTab } from "@/components/vanta/videos/FilmingModeTab";
import { VideoScheduleCard } from "@/components/vanta/videos/VideoScheduleCard";
import { deleteVideoReminders } from "@/lib/reminders";
import { ArrowRight, Bell, BellRing, Trash2 } from "lucide-react";

type RoomMode = "brainstorm" | "standards" | "film";

export default function SingleVideoRoomPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();

  const [ws, setWs] = useState<VideoWorkspace | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<RoomMode>("brainstorm");
  const [scoringTitle, setScoringTitle] = useState(false);
  const [scoringVariantId, setScoringVariantId] = useState<string | null>(null);
  const [scheduleSheetOpen, setScheduleSheetOpen] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    setWs(getWorkspaceById(id));
    setLoaded(true);
  }, [id]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  };

  const updateWorkspace = (next: VideoWorkspace) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    setWs(stamped);
    upsertWorkspace(stamped);
  };

  const readiness = useMemo(() => (ws ? evaluateVideoReadiness(ws) : null), [ws]);

  const handleScoreApprovedTitle = async () => {
    if (!ws || !ws.approvedTitle.trim()) return;
    setScoringTitle(true);
    try {
      const res = await studioApi.scoreTitle(ws.approvedTitle.trim());
      const score = Number(res?.score ?? 0);
      const nextAlts = ws.altTitles.map((v) =>
        v.text === ws.approvedTitle ? { ...v, score } : v
      );
      updateWorkspace({
        ...ws,
        titleScore: score,
        titleReasons: res?.reasons || [],
        altTitles: nextAlts,
      });
      if (typeof window !== "undefined") localStorage.setItem("vanta_checked_title", "1");
      showToast(`قوة العنوان: ${score}/99`);
    } catch (err: any) {
      showToast(err?.message || "تعذر فحص العنوان دلوقتي");
    } finally {
      setScoringTitle(false);
    }
  };

  const handleScoreVariant = async (variant: VideoTitleVariant) => {
    if (!ws || !variant.text.trim()) return;
    setScoringVariantId(variant.id);
    try {
      const res = await studioApi.scoreTitle(variant.text.trim());
      const score = Number(res?.score ?? 0);
      const nextAlts = ws.altTitles.map((v) =>
        v.id === variant.id ? { ...v, score } : v
      );
      const patch: Partial<VideoWorkspace> = { altTitles: nextAlts };
      if (variant.text === ws.approvedTitle) {
        patch.titleScore = score;
        patch.titleReasons = res?.reasons || [];
      }
      updateWorkspace({ ...ws, ...patch });
      if (typeof window !== "undefined") localStorage.setItem("vanta_checked_title", "1");
      showToast(`قوة النسخة: ${score}/99`);
    } catch (err: any) {
      showToast(err?.message || "تعذر الفحص — تأكد من تسجيل الدخول والنت");
    } finally {
      setScoringVariantId(null);
    }
  };

  const handleDeleteRoom = () => {
    deleteVideoReminders(id);
    deleteWorkspace(id);
    router.push("/videos");
  };

  if (!loaded) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
      </div>
    );
  }

  if (!ws || !readiness) {
    return (
      <div className="min-h-screen bg-[#050505] text-[#FFFFFF] p-6 flex flex-col items-center justify-center text-center space-y-4">
        <h1 className="text-[20px] font-bold">غرفة الفيديو مش موجودة</h1>
        <p className="text-[14px] text-[#9A9A9A]">
          ممكن تكون اتمسحت أو الرابط قديم. ارجع لكل الفيديوهات وابدأ غرفة جديدة.
        </p>
        <Link
          href="/videos"
          className="min-h-[48px] px-6 rounded-full bg-[#C4FF00] text-[#050505] text-[14px] font-bold flex items-center justify-center"
        >
          رجوع للفيديوهات
        </Link>
      </div>
    );
  }

  const ringColor =
    readiness.total >= 85
      ? "#C4FF00"
      : readiness.total >= 65
        ? "#00BB7F"
        : readiness.total >= 40
          ? "#F99C00"
          : "#FFFFFF";

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF]">
      <Toast message={toast} />

      {/* الهيدر المدمج المقسوم بموجة */}
      <header className="sticky top-0 z-30 bg-[#050505]">
        <div className="bg-[#1D1D1D] px-3 pt-3 pb-2 space-y-2">
          <div className="flex items-center gap-2">
            <Link
              href="/videos"
              aria-label="رجوع لكل الفيديوهات"
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#141414] text-[#FFFFFF] flex items-center justify-center shrink-0"
            >
              <ArrowRight className="w-5 h-5" />
            </Link>

            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={ws.name}
                onChange={(e) => updateWorkspace({ ...ws, name: e.target.value })}
                aria-label="اسم غرفة الفيديو"
                className="w-full bg-transparent text-[16px] font-bold text-[#FFFFFF] outline-none truncate"
              />
              <div className="flex items-center gap-2 text-[12px] text-[#9A9A9A]">
                <button
                  type="button"
                  onClick={() =>
                    updateWorkspace({
                      ...ws,
                      format: ws.format === "short" ? "long" : "short",
                    })
                  }
                  className="text-[#C4FF00] font-bold"
                >
                  {ws.format === "short" ? "فيديو قصير" : "فيديو طويل"}
                </button>
                <span>·</span>
                <span>{readiness.label}</span>
              </div>
            </div>

            <RingGauge
              value={readiness.total}
              max={100}
              size={48}
              strokeWidth={4}
              color={ringColor}
              label={`${readiness.total}`}
            />

            <button
              type="button"
              onClick={() => setScheduleSheetOpen(true)}
              aria-label="جدولة ميعاد وتذكير للفيديو"
              className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center shrink-0 ${
                ws.schedule?.enabled
                  ? "bg-[#C4FF00] text-[#050505]"
                  : "bg-[#141414] text-[#C4FF00]"
              }`}
            >
              {ws.schedule?.enabled ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleDeleteRoom}
              aria-label="حذف الغرفة"
              className="min-w-[44px] min-h-[44px] rounded-full bg-[#141414] text-[#9A9A9A] hover:text-[#FF2357] flex items-center justify-center shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* شريط المرحلة (قابل للتغيير بضغطة) */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {VIDEO_STAGES.map((st) => {
              const active = ws.stage === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => updateWorkspace({ ...ws, stage: st.id })}
                  className={`min-h-[34px] px-2.5 rounded-full text-[12px] font-bold shrink-0 transition-colors ${
                    active ? "bg-[#C4FF00]/20 text-[#C4FF00]" : "text-[#9A9A9A] hover:text-[#FFFFFF]"
                  }`}
                >
                  {st.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <WaveDivider topColor="#1D1D1D" bottomColor="#050505" height={12} />

        {/* مبدّل الـ 3 أوضاع (صفر لخبطة!) */}
        <div className="px-4 pb-2.5">
          <div className="grid grid-cols-3 gap-1 bg-[#141414] p-1 rounded-full">
            {(
              [
                ["brainstorm", "١. التفكير"],
                ["standards", "٢. المعايير"],
                ["film", "٣. التصوير"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`min-h-[44px] rounded-full text-[13px] font-bold transition-colors ${
                  mode === id ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="px-4 pt-1">
        {mode === "brainstorm" && (
          <BrainstormTab
            ws={ws}
            readiness={readiness}
            onChange={updateWorkspace}
            onScoreTitle={handleScoreApprovedTitle}
            scoringTitle={scoringTitle}
            onGoToStandards={() => setMode("standards")}
            onGoToFilm={() => setMode("film")}
            onToast={showToast}
          />
        )}

        {mode === "standards" && (
          <StandardsTab
            ws={ws}
            readiness={readiness}
            onChange={updateWorkspace}
            onScoreVariant={handleScoreVariant}
            scoringId={scoringVariantId}
            onToast={showToast}
          />
        )}

        {mode === "film" && (
          <FilmingModeTab
            ws={ws}
            readiness={readiness}
            onChange={updateWorkspace}
            onToast={showToast}
          />
        )}
      </main>

      <Sheet
        open={scheduleSheetOpen}
        onClose={() => setScheduleSheetOpen(false)}
        title="ميعاد الفيديو والتذكير"
      >
        <VideoScheduleCard
          ws={ws}
          onChange={updateWorkspace}
          onToast={showToast}
          compact
        />
      </Sheet>
    </div>
  );
}
