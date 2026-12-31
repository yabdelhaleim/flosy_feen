"use client";

import { useEffect, useRef, useState } from "react";
import {
  MESSAGE_TAGS,
  applyTagToWorkspace,
  formatDurationArabic,
  suggestMessageTag,
  type MessageTag,
  type ReadinessResult,
  type VideoMessage,
  type VideoWorkspace,
} from "@/lib/videoWorkspace";
import { Badge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";

const QUICK_STARTERS = [
  "أغلب الناس بتغلط في الخطوة دي وبتضيع وقتها...",
  "لقطة مقارنة سريعة على الشاشة قبل / بعد",
  "لو جرّبت الطريقة دي اكتبلي نتيجتك في الكومنتات",
];

const TAG_LABELS: Record<MessageTag, string> = {
  title: "عنوان",
  hook: "مقدمة",
  script: "سكريبت",
  broll: "لقطة",
  cta: "تفاعل",
  task: "مهمة",
  note: "ملاحظة",
};

/**
 * غرفة التفكير الهجينة (شات تفكير حر + تثبيت فوري لعناصر التنفيذ)
 * صفر ذكاء اصطناعي مزيّف — كل رسالة أنت بتصنّفها بضغطة واحدة (مع اقتراح ذكي حتمي)
 */
export function BrainstormTab({
  ws,
  readiness,
  onChange,
  onScoreTitle,
  scoringTitle,
  onGoToStandards,
  onGoToFilm,
  onToast,
}: {
  ws: VideoWorkspace;
  readiness: ReadinessResult;
  onChange: (next: VideoWorkspace) => void;
  onScoreTitle: () => void;
  scoringTitle: boolean;
  onGoToStandards: () => void;
  onGoToFilm: () => void;
  onToast: (msg: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [ws.messages.length]);

  const sendMessage = (raw: string, fromVoice = false) => {
    const clean = raw.trim();
    if (!clean) return;
    const msg: VideoMessage = {
      id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      createdAt: new Date().toISOString(),
      fromVoice,
    };
    onChange({
      ...ws,
      messages: [...ws.messages, msg],
    });
    setDraft("");
  };

  const handleAssignTag = (msg: VideoMessage, tag: MessageTag) => {
    const updatedMessages = ws.messages.map((m) =>
      m.id === msg.id ? { ...m, tag } : m
    );
    const updated = applyTagToWorkspace({ ...ws, messages: updatedMessages }, msg.text, tag);
    onChange(updated);
    const labelMap: Record<MessageTag, string> = {
      title: "اتثبّت كعنوان معتمد — تقدر تفحصه فوق",
      hook: "اتثبّت كمقدمة (أول 5 ثواني)",
      script: "انضاف لفقرات السكريبت",
      broll: "انضاف كلقطة بصرية للتصوير",
      cta: "انضاف كدعوة تفاعل في النهاية",
      task: "انضاف لقائمة مهام التنفيذ",
      note: "اتحفظ كملاحظة",
    };
    onToast(labelMap[tag]);
  };

  const handleDeleteMessage = (id: string) => {
    onChange({
      ...ws,
      messages: ws.messages.filter((m) => m.id !== id),
    });
  };

  const startVoice = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onToast("المتصفح مش بيدعم الصوت — اكتب فكرتك هنا");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "ar-EG";
    recognition.onstart = () => setListening(true);
    recognition.onresult = (e: any) => {
      setListening(false);
      const transcript = e.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        sendMessage(transcript, true);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      onToast("ما سمعتش الصوت كويس — جرّب تاني");
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const openTasksCount = ws.tasks.filter((t) => !t.done).length;
  const scriptCount = ws.scriptBlocks.length;

  return (
    <div className="space-y-3 pb-24">
      {/* الخلاصة المثبّتة فوق الشات — عشان أفكارك متضيعش أبداً */}
      <section className="vanta-bento-tile bg-[#141414]">
        <button
          type="button"
          onClick={() => setPinOpen((p) => !p)}
          className="w-full bg-[#1D1D1D] px-4 py-3 flex items-center justify-between gap-2 text-right"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[12px] font-bold text-[#C4FF00]">المثبّت في الفيديو</span>
              {ws.titleScore !== undefined && (
                <Badge tone="volt" className="font-display">
                  عنوان {ws.titleScore}/99
                </Badge>
              )}
              <span className="text-[12px] text-[#9A9A9A] font-display">
                · {scriptCount} فقرة · {formatDurationArabic(readiness.estimatedSeconds)}
              </span>
            </div>
            <p className="text-[14px] font-bold text-[#FFFFFF] truncate">
              {ws.approvedTitle || "لسه مختارتش عنوان — اكتب فكرة وعلّمها «عنوان»"}
            </p>
          </div>
          {pinOpen ? (
            <ChevronUp className="w-5 h-5 text-[#9A9A9A] shrink-0" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#9A9A9A] shrink-0" />
          )}
        </button>

        <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={12} />

        <div className="px-4 pb-3 pt-0.5 space-y-2.5">
          {/* أهم حاجة ناقصة الآن — توجيه مباشر بدون توهان */}
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="text-[#9A9A9A] truncate">
              الناقص: <strong className="text-[#FFFFFF]">{readiness.nextMissingTip}</strong>
            </span>
            <button
              type="button"
              onClick={onGoToStandards}
              className="text-[#C4FF00] font-bold shrink-0 min-h-[44px] px-1 flex items-center"
            >
              المعايير
            </button>
          </div>

          {pinOpen && (
            <div className="space-y-2.5 pt-1 border-t border-[#2A2A2A]/70 animate-fadeIn">
              <div className="rounded-[12px] bg-[#050505] p-3 space-y-1">
                <span className="text-[12px] font-semibold text-[#9A9A9A] block">المقدمة (أول 5 ثواني)</span>
                <p className="text-[13px] text-[#FFFFFF] leading-relaxed">
                  {ws.hook || "لسه فاضية — علّم أي رسالة تحت كـ «مقدمة»"}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[12px] bg-[#050505] p-2.5 text-center">
                  <bdi className="block text-[18px] font-bold font-display text-[#C4FF00]">
                    {scriptCount}
                  </bdi>
                  <span className="text-[12px] text-[#9A9A9A]">فقرة ولقطة</span>
                </div>
                <div className="rounded-[12px] bg-[#050505] p-2.5 text-center">
                  <bdi className="block text-[18px] font-bold font-display text-[#FFFFFF]">
                    {openTasksCount}
                  </bdi>
                  <span className="text-[12px] text-[#9A9A9A]">مهمة باقية</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onScoreTitle}
                  disabled={!ws.approvedTitle.trim() || scoringTitle}
                  className="min-h-[44px] rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[13px] font-bold disabled:opacity-40"
                >
                  {scoringTitle ? "جاري الفحص..." : "افحص العنوان"}
                </button>
                <button
                  type="button"
                  onClick={onGoToFilm}
                  className="min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center justify-center gap-1.5"
                >
                  <Clapperboard className="w-4 h-4" />
                  <span>وضع التصوير</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* سجل التفكير والرسائل */}
      {ws.messages.length === 0 ? (
        <section className="vanta-tonal-card p-5 text-center space-y-3">
          <div className="w-11 h-11 rounded-full bg-[#C4FF00]/15 text-[#C4FF00] mx-auto flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-[16px] font-bold text-[#FFFFFF]">ارمي أي فكرة تيجي في دماغك هنا</h3>
            <p className="text-[13px] text-[#9A9A9A] leading-relaxed">
              اكتب أو سجّل بصوتك بحرية — وبعدها بضغطة واحدة حوّلها لـ عنوان، مقدمة، سكريبت، لقطة، أو مهمة.
            </p>
          </div>
          <div className="space-y-2 pt-1">
            {QUICK_STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendMessage(s)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-[14px] bg-[#050505] text-[13px] text-[#9A9A9A] hover:text-[#FFFFFF] text-right transition-colors"
              >
                + «{s}»
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-2.5">
          {ws.messages.map((msg) => {
            const suggested = suggestMessageTag(msg.text);
            return (
              <article
                key={msg.id}
                className="vanta-tonal-card p-3.5 space-y-2.5 animate-rise"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {msg.tag ? (
                        <Badge tone="volt">
                          <Check className="w-3 h-3" /> اتثبّت: {TAG_LABELS[msg.tag]}
                        </Badge>
                      ) : suggested !== "note" ? (
                        <span className="text-[12px] text-[#9A9A9A]">
                          أنسب حاجة: <strong className="text-[#C4FF00]">{TAG_LABELS[suggested]}</strong>
                        </span>
                      ) : null}
                      {msg.fromVoice && <Badge tone="neutral">صوت</Badge>}
                    </div>
                    <p className="text-[15px] text-[#FFFFFF] leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="حذف الرسالة"
                    onClick={() => handleDeleteMessage(msg.id)}
                    className="w-[44px] h-[44px] -m-2 flex items-center justify-center text-[#666666] hover:text-[#FF2357] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* أزرار التحويل الفوري للتنفيذ */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                  {MESSAGE_TAGS.map((t) => {
                    const isApplied = msg.tag === t.id;
                    const isSuggested = !msg.tag && suggested === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleAssignTag(msg, t.id)}
                        title={t.hint}
                        className={`min-h-[44px] px-3 rounded-full text-[12px] font-bold shrink-0 border transition-colors ${
                          isApplied
                            ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00]"
                            : isSuggested
                              ? "bg-[#1D1D1D] text-[#C4FF00] border-[#C4FF00]/60"
                              : "bg-[#050505] text-[#9A9A9A] border-transparent hover:text-[#FFFFFF]"
                        }`}
                      >
                        {isApplied ? `✓ ${t.label}` : `+ ${t.label}`}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
          <div ref={endRef} />
        </div>
      )}

      {/* شريط الكتابة والصوت الثابت أسفل الشاشة */}
      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto z-40 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2 vanta-nav-glass border-t border-[#2A2A2A]/70">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(draft);
          }}
          className="flex items-center gap-2"
        >
          <button
            type="button"
            onClick={startVoice}
            aria-label="سجّل فكرة بالصوت"
            className={`min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center shrink-0 transition-colors ${
              listening
                ? "bg-[#FF2357] text-[#FFFFFF] animate-pulse"
                : "bg-[#1D1D1D] text-[#C4FF00] border border-[#2A2A2A]"
            }`}
          >
            {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={listening ? "بتسمع دلوقتي..." : "اكتب فكرة، عنوان، لقطة، أو مهمة..."}
            className="clean-input flex-1 min-h-[48px] px-4 text-[15px] font-medium"
          />

          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="إضافة لغرفة الفيديو"
            className="min-w-[48px] min-h-[48px] rounded-full bg-[#C4FF00] text-[#050505] disabled:bg-[#2A2A2A] disabled:text-[#666666] flex items-center justify-center shrink-0 transition-colors"
          >
            <Send className="w-5 h-5 -scale-x-100" />
          </button>
        </form>
      </div>
    </div>
  );
}
