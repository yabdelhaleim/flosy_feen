"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { assistantApi, getUser, summaryApi } from "@/lib/api";
import { formatMoney } from "@/lib/formatters";
import { AppBar, Card, Chip, Toast } from "@/components/ui";
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronUp, RotateCcw, Send, Sparkles, X } from "lucide-react";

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
  const [toast, setToast] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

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

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;

    if (!textOverride) setInput("");
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await assistantApi.chat(text, context);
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

      <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-36">
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const isThinkingOpen = Boolean(expandedThinking[msg.id]);
          const isCorrectionOpen = correctionOpenId === msg.id;

          return (
            <div key={msg.id} className={`flex ${isUser ? "justify-start" : "justify-end"}`}>
              <div
                className={`max-w-[90%] rounded-[12px] p-3.5 space-y-2.5 border ${
                  isUser
                    ? "bg-[#1D1D1D] border-[#3A3A3A] text-[#FFFFFF]"
                    : "bg-[#141414] border-[#2A2A2A] text-[#FFFFFF]"
                }`}
              >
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

                {/* زر التعلّم السلبي التصحيحي ("مش ده قصدي") */}
                {!isUser &&
                  msg.id !== "welcome" &&
                  msg.originalPhrase &&
                  msg.intent &&
                  msg.intent !== "ambiguous" &&
                  msg.intent !== "out_of_domain" && (
                    <div className="pt-1 border-t border-[#2A2A2A]/70 space-y-2">
                      <button
                        type="button"
                        onClick={() =>
                          setCorrectionOpenId(isCorrectionOpen ? null : msg.id)
                        }
                        className="text-[11px] text-[#666666] hover:text-[#9A9A9A]"
                      >
                        مش ده قصدي
                      </button>

                      {isCorrectionOpen && (
                        <div className="flex flex-wrap gap-1.5">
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
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="اسأل عن حسابك أو قولي أعملك خطة..."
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
