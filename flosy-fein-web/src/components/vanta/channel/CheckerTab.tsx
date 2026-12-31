"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createWorkspace } from "@/lib/videoWorkspace";
import { formatNumber } from "@/lib/formatters";
import { Badge, EmptyState, PrimaryButton, RingGauge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { BarChart2, Bookmark, CheckCircle2, Clapperboard, Eye, Radar, Target, Video } from "lucide-react";

export function CheckerTab({
  initialMode = "title",
  titleInput,
  onTitleInputChange,
  titleScoreData,
  scoringTitle,
  onScoreTitle,
  onSaveTitleAsIdea,
  onConvertTitle,
  channelInput,
  onChannelInputChange,
  loadingChannel,
  channelData,
  channelError,
  onAnalyzeChannel,
  onWatchCompetitor,
}: {
  initialMode?: "title" | "channel";
  titleInput: string;
  onTitleInputChange: (v: string) => void;
  titleScoreData: any;
  scoringTitle: boolean;
  onScoreTitle: (e: React.FormEvent) => void;
  onSaveTitleAsIdea?: (title: string, score?: number) => void;
  onConvertTitle?: (title: string) => void;
  channelInput: string;
  onChannelInputChange: (v: string) => void;
  loadingChannel: boolean;
  channelData: any;
  channelError: string;
  onAnalyzeChannel: (e: React.FormEvent) => void;
  onWatchCompetitor?: (handle: string) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"title" | "channel">(initialMode);

  const handleOpenInRoom = () => {
    const clean = titleInput.trim();
    if (!clean) return;
    const ws = createWorkspace({
      name: clean,
      approvedTitle: clean,
      titleScore: titleScoreData?.score,
      titleReasons: titleScoreData?.reasons,
    });
    router.push(`/videos/${ws.id}`);
  };

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  return (
    <div className="space-y-3.5">
      {/* مبدّل خفيف داخل الأداة نفسها */}
      <div className="grid grid-cols-2 gap-1.5 bg-[#141414] p-1 rounded-full">
        <button
          type="button"
          onClick={() => setMode("title")}
          className={`min-h-[44px] rounded-full text-[13px] font-bold transition-colors ${
            mode === "title" ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
          }`}
        >
          فحص عنوان
        </button>
        <button
          type="button"
          onClick={() => setMode("channel")}
          className={`min-h-[44px] rounded-full text-[13px] font-bold transition-colors ${
            mode === "channel" ? "bg-[#C4FF00] text-[#050505]" : "text-[#9A9A9A]"
          }`}
        >
          فحص قناة
        </button>
      </div>

      {mode === "title" ? (
        <div className="space-y-3.5 animate-fadeIn">
          <section className="vanta-bento-tile bg-[#141414]">
            <div className="bg-[#1D1D1D] px-4 pt-4 pb-2.5">
              <h2 className="text-[16px] font-bold text-[#FFFFFF]">اختبر عنوان الفيديو قبل النشر</h2>
              <p className="text-[12px] text-[#9A9A9A] mt-0.5">
                شوف هل العنوان يجذب المشاهد ولا محتاج تقوية
              </p>
            </div>
            <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />
            <form onSubmit={onScoreTitle} className="p-4 pt-1 space-y-2.5">
              <input
                type="text"
                required
                value={titleInput}
                onChange={(e) => onTitleInputChange(e.target.value)}
                placeholder="اكتب عنوان الفيديو هنا..."
                className="clean-input w-full min-h-[48px] px-3.5 text-[15px] font-medium"
              />
              <PrimaryButton type="submit" loading={scoringTitle} className="rounded-full">
                <BarChart2 className="w-4 h-4" />
                <span>احسب قوة العنوان</span>
              </PrimaryButton>
            </form>
          </section>

          {titleScoreData && (
            <section className="vanta-bento-tile bg-[#141414] animate-rise">
              <div className="bg-[#C4FF00] text-[#050505] p-4 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <span className="text-[12px] font-bold text-[#050505]/70 block">النتيجة</span>
                  <p className="text-[18px] font-bold">
                    {Number(titleScoreData.score) >= 75
                      ? "عنوان قوي وجاهز"
                      : Number(titleScoreData.score) >= 50
                        ? "كويس — ممكن يبقى أقوى"
                        : "محتاج إعادة صياغة"}
                  </p>
                </div>
                <RingGauge
                  value={Number(titleScoreData.score || 0)}
                  max={99}
                  size={68}
                  strokeWidth={6}
                  color="#050505"
                  label={String(titleScoreData.score)}
                  sublabel="/ 99"
                />
              </div>
              <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />
              <div className="p-4 pt-1 space-y-3">
                <div className="space-y-2">
                  {titleScoreData.reasons?.map((r: string, i: number) => (
                    <div
                      key={i}
                      className="rounded-[12px] bg-[#050505] px-3 py-2.5 flex items-start gap-2 text-[14px] text-[#FFFFFF]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#C4FF00] shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </div>
                  ))}
                </div>

                {/* حلقات الوصل: فتح غرفة الفيديو أو حفظه بدل طريق مسدود */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={handleOpenInRoom}
                    className="w-full min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <Clapperboard className="w-4 h-4" />
                    <span>افتحه في غرفة الفيديو (سكريبت + تصوير)</span>
                  </button>

                  {(onSaveTitleAsIdea || onConvertTitle) && (
                    <div className="grid grid-cols-2 gap-2">
                      {onSaveTitleAsIdea && (
                        <button
                          type="button"
                          onClick={() => onSaveTitleAsIdea(titleInput, titleScoreData.score)}
                          className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[13px] font-bold flex items-center justify-center gap-1.5"
                        >
                          <Bookmark className="w-4 h-4 text-[#C4FF00]" />
                          <span>احفظه كفكرة</span>
                        </button>
                      )}
                      {onConvertTitle && (
                        <button
                          type="button"
                          onClick={() => onConvertTitle(titleInput)}
                          className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] border border-[#3A3A3A] text-[#C4FF00] text-[13px] font-bold flex items-center justify-center gap-1.5"
                        >
                          <Target className="w-4 h-4 stroke-[2.2]" />
                          <span>ابدأ بيه خطة</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-3.5 animate-fadeIn">
          <section className="vanta-bento-tile bg-[#141414]">
            <div className="bg-[#1D1D1D] px-4 pt-4 pb-2.5">
              <h2 className="text-[16px] font-bold text-[#FFFFFF]">افحص أي قناة يوتيوب</h2>
              <p className="text-[12px] text-[#9A9A9A] mt-0.5">
                شوف عدد المشتركين ومتوسط آخر 10 فيديوهات
              </p>
            </div>
            <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />
            <form onSubmit={onAnalyzeChannel} className="p-4 pt-1 space-y-2.5">
              <input
                type="text"
                required
                value={channelInput}
                onChange={(e) => onChannelInputChange(e.target.value)}
                placeholder="@اسم_القناة أو رابطها"
                className="clean-input w-full min-h-[48px] px-3.5 text-[15px] font-medium"
                dir="ltr"
              />
              <PrimaryButton type="submit" loading={loadingChannel} className="rounded-full">
                <Video className="w-4 h-4" />
                <span>اسحب أرقام القناة</span>
              </PrimaryButton>
            </form>
          </section>

          {channelError && (
            <div className="vanta-tonal-card p-3.5 border-r-2 border-[#FF2357] text-[#FF2357] text-[14px] font-semibold">
              {channelError}
            </div>
          )}

          {channelData ? (
            <div className="space-y-3 animate-rise">
              <section className="vanta-bento-tile bg-[#141414]">
                <div className="bg-[#C4FF00] text-[#050505] px-4 py-3 flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-bold truncate">
                    {channelData.channel?.title || channelInput}
                  </h3>
                  <Badge tone="neutral">تحليل عام</Badge>
                </div>
                <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={14} />
                <div className="p-4 pt-1 space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <bdi className="block text-[19px] font-bold font-display text-[#FFFFFF]">
                        {channelData.channel?.subscribers !== null &&
                        channelData.channel?.subscribers !== undefined
                          ? formatNumber(channelData.channel.subscribers)
                          : "—"}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">مشترك</span>
                    </div>
                    <div className="border-x border-[#2A2A2A]/70">
                      <bdi className="block text-[19px] font-bold font-display text-[#C4FF00]">
                        {formatNumber(channelData.channel?.avg_recent_views ?? 0)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">متوسط آخر 10</span>
                    </div>
                    <div>
                      <bdi className="block text-[19px] font-bold font-display text-[#FFFFFF]">
                        {formatNumber(channelData.channel?.video_count ?? 0)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">فيديو</span>
                    </div>
                  </div>

                  {/* حلقة وصل: راقب المنافس ده مباشرة في خطة النمو */}
                  {onWatchCompetitor && (
                    <button
                      type="button"
                      onClick={() => onWatchCompetitor(channelData.channel?.handle || channelInput)}
                      className="w-full min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center justify-center gap-1.5"
                    >
                      <Radar className="w-4 h-4" />
                      <span>راقب القناة دي في النمو</span>
                    </button>
                  )}
                </div>
              </section>

              <div className="space-y-2">
                {channelData.videos?.map((v: any) => (
                  <a
                    key={v.id}
                    href={v.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block vanta-tonal-card p-3.5 space-y-1.5"
                  >
                    <h5 className="text-[14px] font-bold text-[#FFFFFF] leading-snug">{v.title}</h5>
                    <div className="flex items-center justify-between text-[12px] text-[#9A9A9A]">
                      <span>{v.published_at}</span>
                      <span className="text-[#C4FF00] flex items-center gap-1 font-display font-bold">
                        <Eye className="w-3.5 h-3.5" />
                        <bdi>{formatNumber(v.views)}</bdi>
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          ) : (
            !channelError && (
              <EmptyState
                icon={<Video className="w-8 h-8" />}
                title="افحص قناتك أو أي منافس"
                description="اكتب اسم القناة فوق لمشاهدة الأرقام وأحدث الفيديوهات فوراً."
              />
            )
          )}
        </div>
      )}
    </div>
  );
}
