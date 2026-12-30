"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { assistantApi, getUser, summaryApi } from "@/lib/api";
import { formatMoney } from "@/lib/formatters";
import { AppBar, Card, Chip, Toast } from "@/components/ui";
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronUp, Reply, RotateCcw, Send, Sparkles, X } from "lucide-react";

interface ReplyPreview {
  id: string;
  role: "user" | "assistant";
  excerpt: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  intent?: string;
  confidence?: number;
  thinking?: string[];
  permissionAction?: {
    type: string;
    label: string;
    summary: string;
    payload: Record<string, any>;
  } | null;
  actionStatus?: "pending" | "executed" | "cancelled";
  executedRedirect?: { href: string; label: string } | null;
  clarifyOptions?: { intent: string; label: string; phrase: string }[] | null;
  aliasPrompt?: {
    alias: string;
    phrase: string;
    categories: { id: string; label: string }[];
  } | null;
  candidates?: { intent: string; label: string }[] | null;
  originalPhrase?: string;
  learnedNote?: string;
  link?: { label: string; href: string } | null;
  replyTo?: ReplyPreview | null;
  context?: Record<string, any> | null;
}

const QUICK_PROMPTS = [
  "عليا كام النهاردة؟",
  "عايز أجيب شركات براندنج تمضي معايا إيه اللي ناقصني؟",
  "محتوى برمجة من غير تيكنيكال يجيب ديلات",
  "المرتب هيكفي إمتى؟",
  "ليه فاضلي قليل؟",
  "صرفت كام امبارح؟",
  "امسح آخر مصروف",
];

const FALLBACK_TEACH_INTENTS = [
  { intent: "daily_budget", label: "فاضلي كام النهاردة؟" },
  { intent: "account_due", label: "الأقساط والالتزامات" },
  { intent: "root_cause_budget", label: "فلوسي راحت فين؟" },
  { intent: "plan_create_draft", label: "بناء خطة هدف" },
  { intent: "plan_status", label: "متابعة هدفي ومهامي" },
];

export default function AssistantPage() {
  const router = useRouter();
  const [summary, setSummary] = useState<any>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [expandedThinking, setExpandedThinking] = useState<Record<string, boolean>>({});
  const [correctionOpenId, setCorrectionOpenId] = useState<string | null>(null);
  const [context, setContext] = useState<Record<string, any>>({});
  const [replyingTo, setReplyingTo] = useState<ReplyPreview | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [swipeState, setSwipeState] = useState<{ id: string; offset: number } | null>(null);
  const [toast, setToast] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const touchTrackRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    locked: "x" | "y" | null;
    offset: number;
  } | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  useEffect(() => {
    if (!getUser()) {
      router.push("/auth/login");
      return;
    }

    Promise.all([summaryApi.get().catch(() => null), assistantApi.history().catch(() => [])]).then(
      ([s, hist]) => {
        if (s) setSummary(s);
        if (Array.isArray(hist) && hist.length > 0) {
          setMessages(hist);
          const lastWithContext = [...hist].reverse().find((m: ChatMessage) => m.context);
          if (lastWithContext?.context) {
            setContext(lastWithContext.context);
          }
          return;
        }

        const welcomeText = !s?.salary?.is_set
          ? "أهلاً بيك! قولّي مرتبك أو اكتبلي عايز توصل لإيه في الشهر ده وأنا أجهزلك الخطة."
          : !s?.active_goal
            ? "أهلاً بيك! فاضل لك النهاردة " +
              formatMoney(s?.budget?.remaining_today ?? 0, 0) +
              " ج.م. قولي عايز تعمل خطة لإيه، أو اسألني «عليا كام النهاردة؟»."
            : "أهلاً بيك! شايف وضعك المالي وهدفك «" +
              s.active_goal.title +
              "». اسألني أي سؤال عن حسابك أو اطلب تعديل خطتك.";

        setMessages([
          {
            id: "welcome",
            role: "assistant",
            text: welcomeText,
          },
        ]);
      }
    );
  }, [router]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const appendBotResponse = (res: any) => {
    if (res?.context) setContext(res.context);
    const botMsg: ChatMessage = {
      id: res?.message_id || `a-${Date.now()}`,
      role: "assistant",
      text: res?.reply || "تم.",
      intent: res?.intent,
      confidence: res?.confidence,
      thinking: res?.thinking_steps || [],
      permissionAction: res?.permission_action || null,
      actionStatus: res?.permission_action ? "pending" : undefined,
      clarifyOptions: res?.clarify_options || null,
      aliasPrompt: res?.alias_prompt || null,
      candidates: res?.candidates || null,
      originalPhrase: res?.original_phrase,
      learnedNote: res?.learned_note,
      link: res?.link || null,
    };
    setMessages((prev) => [...prev, botMsg]);
  };

  const selectReplyTarget = (msg: ChatMessage) => {
    const cleaned = msg.text.replace(/\s+/g, " ").trim();
    const excerpt = cleaned.length > 100 ? `${cleaned.slice(0, 97)}...` : cleaned;
    setReplyingTo({ id: msg.id, role: msg.role, excerpt });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(15);
      } catch {
        // ignore vibration restrictions
      }
    }
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const scrollToMessage = (targetId: string) => {
    const el = document.getElementById(`chat-msg-${targetId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(targetId);
    setTimeout(() => setHighlightedId((cur) => (cur === targetId ? null : cur)), 1600);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    const activeReply = !textOverride ? replyingTo : null;
    if (!textOverride) {
      setInput("");
      setReplyingTo(null);
    }

    const tempUserId = `u-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: tempUserId,
      role: "user",
      text,
      replyTo: activeReply,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await assistantApi.chat(text, context, activeReply?.id);
      if (res?.user_message_id) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempUserId ? { ...m, id: String(res.user_message_id) } : m))
        );
      }
      appendBotResponse(res);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: err?.message || "حصلت مشكلة مؤقتة، جرب تاني.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleTeachIntent = async (
    msg: ChatMessage,
    chosenIntent: string,
    wrongIntent?: string
  ) => {
    if (sending || !msg.originalPhrase) return;
    setSending(true);
    setCorrectionOpenId(null);
    try {
      const res = await assistantApi.learn({
        phrase: msg.originalPhrase,
        intent: chosenIntent,
        wrong_intent: wrongIntent,
      });
      appendBotResponse(res);
      showToast("اتعلّمتها! هفهمها أسرع المرة الجاية");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ التعليم");
    } finally {
      setSending(false);
    }
  };

  const handleTeachAlias = async (msg: ChatMessage, categoryId: string) => {
    if (sending || !msg.aliasPrompt) return;
    setSending(true);
    try {
      const res = await assistantApi.learn({
        alias: msg.aliasPrompt.alias,
        category: categoryId,
        phrase: msg.aliasPrompt.phrase,
      });
      appendBotResponse(res);
      showToast("اتحفظت في قاموسك");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ التصنيف");
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = async () => {
    if (sending) return;
    try {
      await assistantApi.clearHistory();
      setContext({});
      setReplyingTo(null);
      setMessages([
        {
          id: "welcome",
          role: "assistant",
          text: "بدأنا محادثة جديدة! اسألني عن فلوسك أو قولي هدفك وأنا أجهزلك الخطة.",
        },
      ]);
      showToast("تم بدء محادثة جديدة");
    } catch {
      showToast("تعذر مسح المحادثة");
    }
  };

  const renderFormattedText = (text: string) => {
    return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={idx} className="text-[#C4FF00] font-bold">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const handleGrantPermission = async (msg: ChatMessage) => {
    if (!msg.permissionAction || executingId) return;
    setExecutingId(msg.id);
    try {
      const res = await assistantApi.execute(
        msg.permissionAction.type,
        msg.permissionAction.payload,
        msg.id
      );
      const resultData = res?.data || {};
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                actionStatus: "executed",
                executedRedirect: resultData.redirect_href
                  ? { href: resultData.redirect_href, label: resultData.redirect_label || "افتح الآن" }
                  : null,
              }
            : m
        )
      );
      setContext({});
      showToast(res?.message || "تم التنفيذ");
      summaryApi.get().then(setSummary).catch(() => {});
    } catch (err: any) {
      showToast(err?.message || "تعذر التنفيذ");
    } finally {
      setExecutingId(null);
    }
  };

  const handleCancelPermission = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: "cancelled" } : m))
    );
    setContext((prev) => ({ ...prev, pending_action: undefined }));
    showToast("تم الإلغاء");
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] flex flex-col">
      <Toast message={toast} />

      <AppBar
        title="المساعد الشخصي"
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearChat}
              className="min-h-[36px] px-3 rounded-[999px] bg-[#141414] border border-[#C4FF00]/50 hover:border-[#C4FF00] text-[#C4FF00] text-[12px] font-bold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>شات جديد</span>
            </button>
            <Link
              href="/"
              aria-label="رجوع"
              className="w-[44px] h-[44px] flex items-center justify-center text-[#9A9A9A] hover:text-[#FFFFFF]"
            >
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        }
      />

      {summary && (
        <div className="px-4 py-2 bg-[#141414] border-b border-[#2A2A2A] flex items-center justify-between text-[11px] font-semibold text-[#9A9A9A] font-display tabular-nums">
          <span>
            متاح اليوم:{" "}
            <bdi className="text-[#C4FF00]">
              {summary.salary?.is_set ? `${formatMoney(summary.budget?.remaining_today ?? 0, 0)} ج.م` : "غير محدد"}
            </bdi>
          </span>
          <span>
            المهام:{" "}
            <bdi className="text-[#FFFFFF]">
              {summary.today_tasks?.completed ?? 0} من {summary.today_tasks?.total ?? 0}
            </bdi>
          </span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-3 pb-44">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const isThinkingOpen = Boolean(expandedThinking[msg.id]);
          const isCorrectionOpen = correctionOpenId === msg.id;
          const activeOffset = swipeState?.id === msg.id ? swipeState.offset : 0;
          const swipeProgress = Math.min(1, Math.abs(activeOffset) / 42);
          const isHighlighted = highlightedId === msg.id;

          return (
            <div
              key={msg.id}
              id={`chat-msg-${msg.id}`}
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                touchTrackRef.current = {
                  id: msg.id,
                  startX: e.touches[0].clientX,
                  startY: e.touches[0].clientY,
                  locked: null,
                  offset: 0,
                };
              }}
              onTouchMove={(e) => {
                const track = touchTrackRef.current;
                if (!track || track.id !== msg.id || e.touches.length !== 1) return;
                const dx = e.touches[0].clientX - track.startX;
                const dy = e.touches[0].clientY - track.startY;

                if (track.locked === null) {
                  if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                    track.locked = "y";
                    return;
                  }
                  if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
                    track.locked = "x";
                  } else {
                    return;
                  }
                }
                if (track.locked !== "x") return;

                const clamped = Math.max(-64, Math.min(64, dx));
                track.offset = clamped;
                setSwipeState({ id: msg.id, offset: clamped });
              }}
              onTouchEnd={() => {
                const track = touchTrackRef.current;
                touchTrackRef.current = null;
                setSwipeState(null);
                if (track && track.id === msg.id && Math.abs(track.offset) >= 42) {
                  selectReplyTarget(msg);
                }
              }}
              onTouchCancel={() => {
                touchTrackRef.current = null;
                setSwipeState(null);
              }}
              className={`relative flex items-center touch-pan-y ${isUser ? "justify-start" : "justify-end"}`}
            >
              {/* أيقونة سهم الـ Reply أثناء السحب */}
              {activeOffset !== 0 && (
                <div
                  className={`absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-opacity pointer-events-none ${
                    activeOffset < 0 ? "left-1" : "right-1"
                  } ${swipeProgress >= 1 ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#C4FF00] border border-[#C4FF00]/40"}`}
                  style={{ opacity: swipeProgress }}
                >
                  <Reply className="w-4 h-4" />
                </div>
              )}

              <div
                style={{
                  transform: activeOffset ? `translateX(${activeOffset}px)` : undefined,
                  transition: activeOffset ? "none" : "transform 180ms ease-out, box-shadow 250ms ease",
                }}
                className={`group max-w-[90%] rounded-[12px] p-3.5 space-y-2.5 border ${
                  isHighlighted
                    ? "ring-2 ring-[#C4FF00] border-[#C4FF00]"
                    : isUser
                      ? "bg-[#1D1D1D] border-[#3A3A3A] text-[#FFFFFF]"
                      : "bg-[#141414] border-[#2A2A2A] text-[#FFFFFF]"
                }`}
              >
                {/* مربع الاقتباس داخل الفقاعة عند الرد على رسالة محددة */}
                {msg.replyTo && (
                  <button
                    type="button"
                    onClick={() => scrollToMessage(msg.replyTo!.id)}
                    className="w-full text-right rounded-[8px] bg-[#0B0B0B]/80 border-r-2 border-[#C4FF00] px-2.5 py-1.5 space-y-0.5 hover:bg-[#161616]"
                  >
                    <p className="text-[10px] font-bold text-[#C4FF00]">
                      {msg.replyTo.role === "user" ? "أنت" : "المساعد الشخصي"}
                    </p>
                    <p className="text-[11px] text-[#9A9A9A] truncate">{msg.replyTo.excerpt}</p>
                  </button>
                )}

                {msg.learnedNote && (
                  <p className="text-[11px] font-semibold text-[#00BB7F]">{msg.learnedNote}</p>
                )}

                {!isUser && msg.thinking && msg.thinking.length > 0 && (
                  <div className="border-b border-[#2A2A2A] pb-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedThinking((p) => ({ ...p, [msg.id]: !p[msg.id] }))
                      }
                      className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9A9A9A] hover:text-[#C4FF00]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#C4FF00]" />
                      <span>خطوات التفكير</span>
                      {isThinkingOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isThinkingOpen && (
                      <ul className="mt-2 space-y-1 text-[11px] text-[#9A9A9A] leading-relaxed">
                        {msg.thinking.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <p className="text-[14px] leading-[1.6] whitespace-pre-line">{renderFormattedText(msg.text)}</p>

                {/* أزرار التعلّم النشط عند غموض الجملة */}
                {msg.clarifyOptions && msg.clarifyOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.clarifyOptions.map((opt) => (
                      <button
                        key={opt.intent}
                        type="button"
                        onClick={() =>
                          handleTeachIntent(
                            { ...msg, originalPhrase: opt.phrase },
                            opt.intent
                          )
                        }
                        className="min-h-[34px] px-3 rounded-[999px] bg-[#1D1D1D] border border-[#C4FF00]/50 hover:border-[#C4FF00] text-[12px] font-semibold text-[#C4FF00]"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* أزرار تعليم قاموس أماكن الصرف الشخصية */}
                {msg.aliasPrompt && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {msg.aliasPrompt.categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleTeachAlias(msg, cat.id)}
                        className="min-h-[34px] px-3 rounded-[999px] bg-[#1D1D1D] border border-[#C4FF00]/50 hover:border-[#C4FF00] text-[12px] font-semibold text-[#C4FF00]"
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* كارت طلب الإذن الصريح قبل التنفيذ */}
                {msg.permissionAction && (
                  <Card className="bg-[#1D1D1D] border-[#C4FF00]/40 p-3 space-y-2.5">
                    <p className="text-[12px] font-bold text-[#C4FF00]">
                      {msg.permissionAction.summary}
                    </p>

                    {msg.actionStatus === "pending" && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={executingId === msg.id}
                          onClick={() => handleGrantPermission(msg)}
                          className="flex-1 min-h-[40px] px-3 rounded-[8px] bg-[#C4FF00] text-[#050505] text-[12px] font-bold flex items-center justify-center gap-1"
                        >
                          <Check className="w-4 h-4" />
                          <span>
                            {executingId === msg.id ? "جاري التنفيذ..." : msg.permissionAction.label}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelPermission(msg.id)}
                          aria-label="إلغاء"
                          className="min-h-[40px] px-3 rounded-[8px] border border-[#3A3A3A] text-[#9A9A9A] text-[12px] font-semibold flex items-center justify-center"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {msg.actionStatus === "executed" && (
                      <div className="space-y-2">
                        <p className="text-[12px] font-semibold text-[#00BB7F]">✓ تم التنفيذ بنجاح</p>
                        {msg.executedRedirect && (
                          <Link
                            href={msg.executedRedirect.href}
                            className="inline-flex items-center gap-1 text-[12px] font-bold text-[#C4FF00]"
                          >
                            <span>{msg.executedRedirect.label}</span>
                            <ChevronLeft className="w-4 h-4" />
                          </Link>
                        )}
                      </div>
                    )}

                    {msg.actionStatus === "cancelled" && (
                      <p className="text-[11px] text-[#9A9A9A]">تم إلغاء الطلب — لم يتغير شيء في حسابك.</p>
                    )}
                  </Card>
                )}

                {msg.link && (
                  <Link
                    href={msg.link.href}
                    className="inline-flex items-center gap-1 text-[12px] font-bold text-[#C4FF00]"
                  >
                    <span>{msg.link.label}</span>
                    <ChevronLeft className="w-4 h-4" />
                  </Link>
                )}

                {/* شريط الرد السريع ("رد" للماوس / لسطح المكتب + "مش ده قصدي") */}
                <div className="pt-1 border-t border-[#2A2A2A]/70 flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => selectReplyTarget(msg)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9A9A9A] hover:text-[#C4FF00]"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    <span>رد</span>
                  </button>

                  {!isUser &&
                    msg.id !== "welcome" &&
                    msg.originalPhrase &&
                    msg.intent &&
                    msg.intent !== "ambiguous" &&
                    msg.intent !== "out_of_domain" && (
                      <button
                        type="button"
                        onClick={() =>
                          setCorrectionOpenId(isCorrectionOpen ? null : msg.id)
                        }
                        className="text-[11px] text-[#666666] hover:text-[#9A9A9A]"
                      >
                        مش ده قصدي
                      </button>
                    )}
                </div>

                {!isUser && isCorrectionOpen && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(msg.candidates && msg.candidates.length > 1
                      ? msg.candidates.filter((c) => c.intent !== msg.intent)
                      : FALLBACK_TEACH_INTENTS.filter((c) => c.intent !== msg.intent)
                    )
                      .slice(0, 3)
                      .map((opt) => (
                        <button
                          key={opt.intent}
                          type="button"
                          onClick={() =>
                            handleTeachIntent(msg, opt.intent, msg.intent)
                          }
                          className="min-h-[30px] px-2.5 rounded-[999px] bg-[#1D1D1D] border border-[#3A3A3A] hover:border-[#C4FF00] text-[11px] text-[#FFFFFF]"
                        >
                          {opt.label}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-end">
            <div className="bg-[#141414] border border-[#2A2A2A] rounded-[12px] px-3.5 py-2.5 text-[12px] text-[#9A9A9A]">
              بيفكّر في طلبك...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="fixed bottom-0 left-0 right-0 max-w-md mx-auto bg-[#050505] border-t border-[#2A2A2A] p-3 space-y-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
        {/* شريط معاينة الرد على الرسالة المختارة (زي واتساب) */}
        {replyingTo && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#141414] border border-[#2A2A2A] border-r-2 border-r-[#C4FF00]">
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-[11px] font-bold text-[#C4FF00] flex items-center gap-1">
                <Reply className="w-3 h-3" />
                <span>ترد على {replyingTo.role === "user" ? "رسالتك" : "المساعد الشخصي"}</span>
              </p>
              <p className="text-[12px] text-[#9A9A9A] truncate">{replyingTo.excerpt}</p>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              aria-label="إلغاء الرد"
              className="w-7 h-7 rounded-full flex items-center justify-center text-[#9A9A9A] hover:text-[#FFFFFF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {QUICK_PROMPTS.map((q) => (
            <Chip key={q} label={q} onClick={() => sendMessage(q)} />
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2"
        >
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={replyingTo ? "اكتب ردك على الرسالة دي..." : "اسأل عن حسابك أو قولي أعملك خطة..."}
            className="flex-1 h-[48px] px-3 rounded-[12px] bg-[#141414] border border-[#2A2A2A] focus:border-[#C4FF00] text-[14px] text-[#FFFFFF] outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="إرسال"
            className="w-[48px] h-[48px] rounded-[12px] bg-[#C4FF00] disabled:bg-[#2A2A2A] text-[#050505] disabled:text-[#666666] flex items-center justify-center shrink-0"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
