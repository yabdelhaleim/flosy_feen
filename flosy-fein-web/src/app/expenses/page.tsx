"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { expenseApi, getUser } from "@/lib/api";
import { toLocalDateString } from "@/lib/vanta";
import {
  ArrowRight,
  Plus,
  Mic,
  MicOff,
  Utensils,
  Car,
  ShoppingBag,
  Receipt,
  Home,
  HeartPulse,
  Gamepad2,
  Trash2,
  MoreHorizontal,
} from "lucide-react";

const CATEGORIES = [
  { id: "all", label: "الكل" },
  { id: "transport", label: "مواصلات", icon: Car, text: "text-sky-400" },
  { id: "food", label: "أكل", icon: Utensils, text: "text-[#C4FF00]" },
  { id: "entertainment", label: "ترفيه", icon: Gamepad2, text: "text-purple-400" },
  { id: "shopping", label: "تسوق", icon: ShoppingBag, text: "text-rose-400" },
  { id: "bills", label: "فواتير", icon: Receipt, text: "text-amber-400" },
  { id: "housing", label: "سكن", icon: Home, text: "text-emerald-400" },
  { id: "health", label: "صحة", icon: HeartPulse, text: "text-red-400" },
  { id: "other", label: "أخرى", icon: MoreHorizontal, text: "text-[#9A9A9A]" },
];

export default function ExpensesPage() {
  const router = useRouter();
  const [selectedFilter, setSelectedFilter] = useState("all");
  const [expenses, setExpenses] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [tab, setTab] = useState<"write" | "voice">("write");

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("food");
  const [date, setDate] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceHint, setVoiceHint] = useState("");

  const loadExpenses = async () => {
    try {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      setDate(toLocalDateString());
      const data = await expenseApi.getAll();
      setExpenses(data?.expenses || []);
      setTotal(data?.total || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
    if (typeof window !== "undefined") {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get("action") === "add") {
        setTab("write");
        setShowAddForm(true);
      }
      if (urlParams.get("action") === "voice") {
        setShowAddForm(true);
        setTab("voice");
      }
    }
    const handleQuickOpen = () => {
      setTab("write");
      setShowAddForm(true);
    };
    window.addEventListener("vanta:open-add-expense", handleQuickOpen);
    return () => window.removeEventListener("vanta:open-add-expense", handleQuickOpen);
  }, []);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || !title) return;
    setSubmitting(true);
    try {
      await expenseApi.create({
        title,
        amount: parseFloat(amount),
        category,
        date,
        description,
      });
      setTitle("");
      setAmount("");
      setDescription("");
      setShowAddForm(false);
      await loadExpenses();
    } catch (err: any) {
      alert(err.message || "حدث خطأ أثناء حفظ المصروف");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("هل أنت متأكد من حذف هذا المصروف؟")) return;
    try {
      await expenseApi.delete(id);
      await loadExpenses();
    } catch (err: any) {
      alert(err.message || "فشل الحذف");
    }
  };

  const toggleSpeechRecognition = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("المتصفح الحالي لا يدعم المايكروفون مباشرة، جرب الجمل النموذجية بالأسفل!");
      return;
    }

    if (isRecording) {
      setIsRecording(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "ar-EG";
      recognition.interimResults = false;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsRecording(true);
        setVoiceHint("🎙️ جاري الاستماع... اتكلم بالمصري، مثلاً: 'صرفت 250 جنيه طلبات أونلاين'");
      };

      recognition.onresult = (event: any) => {
        const text = event.results[0][0].transcript;
        setTranscript(text);
        setIsRecording(false);
        parseEgyptianSpeech(text);
      };

      recognition.onerror = () => {
        setIsRecording(false);
        setVoiceHint("⚠️ تعذر التقاط الصوت، تأكد من إذن المايك أو اختر جملة بالأسفل.");
      };

      recognition.onend = () => setIsRecording(false);
      recognition.start();
    } catch {
      setIsRecording(false);
      setVoiceHint("حدث خطأ أثناء فتح المايكروفون.");
    }
  };

  const parseEgyptianSpeech = (rawText: string) => {
    const normalized = rawText
      .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d).toString())
      .toLowerCase();

    let detectedAmount = "";
    const directNumber = normalized.match(/\d+(\.\d+)?/);
    if (directNumber) {
      detectedAmount = directNumber[0];
    } else {
      if (normalized.includes("الفين") || normalized.includes("ألفين")) detectedAmount = "2000";
      else if (normalized.includes("الف") || normalized.includes("ألف")) detectedAmount = "1000";
      else if (normalized.includes("خمسمية") || normalized.includes("خمسميه")) detectedAmount = "500";
      else if (normalized.includes("ربعمية")) detectedAmount = "400";
      else if (normalized.includes("تلتمية") || normalized.includes("تلتومية")) detectedAmount = "300";
      else if (normalized.includes("ميتين") || normalized.includes("مائتين")) detectedAmount = "200";
      else if (normalized.includes("مية") || normalized.includes("ميه") || normalized.includes("مائة")) detectedAmount = "100";
      else if (normalized.includes("خمسين")) detectedAmount = "50";
      else if (normalized.includes("عشرين")) detectedAmount = "20";
      else if (normalized.includes("عشرة") || normalized.includes("عشره")) detectedAmount = "10";
    }
    if (detectedAmount) setAmount(detectedAmount);

    let detectedCategory = "shopping";
    let detectedTitle = rawText;

    if (/(غدا|عشا|فطار|مطعم|اكل|أكل|كافيه|قهوة|شاي|عصير|سندوتش)/.test(normalized)) {
      detectedCategory = "food";
      detectedTitle = "أكل ومطاعم";
    } else if (/(بنزين|تاكسي|اوبر|أوبر|مواصلات|مترو|ميكروباص|توكتوك|توتوك|كارتة)/.test(normalized)) {
      detectedCategory = "transport";
      detectedTitle = "مواصلات وبنزين";
    } else if (/(كهربا|غاز|نت|فاتورة|فواتير|رصيد|باقة|شحن)/.test(normalized)) {
      detectedCategory = "bills";
      detectedTitle = "فواتير وشحن";
    } else if (/(دوا|صيدلية|دكتور|كشف|تحاليل|علاج)/.test(normalized)) {
      detectedCategory = "health";
      detectedTitle = "صحة وعلاج";
    } else if (/(سينما|بلايستيشن|خروجة|فسحة|ماتش|كورة)/.test(normalized)) {
      detectedCategory = "entertainment";
      detectedTitle = "ترفيه وخروجات";
    } else if (/(ايجار|إيجار|سباك|كهربائي|صيانة)/.test(normalized)) {
      detectedCategory = "housing";
      detectedTitle = "سكن وصيانة";
    } else if (/(شوبينج|لبس|هدوم|سوبر ماركت|كارفور|طلبات)/.test(normalized)) {
      detectedCategory = "shopping";
      detectedTitle = "تسوق وطلبات";
    }

    setCategory(detectedCategory);
    setTitle(detectedTitle);
    setDescription(`مسجل صوتياً: "${rawText}"`);
    setTab("write");
    setVoiceHint(`تم استخراج المصروف (${detectedAmount ? detectedAmount + " ج.م" : "راجع المبلغ"})! اضغط حفظ.`);
  };

  const filteredExpenses = expenses.filter((exp) =>
    selectedFilter === "all" ? true : exp.category === selectedFilter
  );
  const filteredTotal = filteredExpenses.reduce(
    (sum, exp) => sum + (parseFloat(exp.amount) || 0),
    0
  );

  return (
    <div className="flex-1 flex flex-col bg-[#050505] text-white min-h-screen pb-28 px-4 pt-5 space-y-4 select-none">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
              EXPENSES TRACKER
            </p>
            <h1 className="text-xl font-black text-white">المصاريف اليومية</h1>
          </div>
        </div>

        <button
          onClick={() => setShowAddForm(true)}
          className="w-10 h-10 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shadow-[0_0_20px_rgba(196,255,0,0.3)] active:scale-95 transition-transform"
          title="إضافة مصروف"
        >
          <Plus className="w-5 h-5 stroke-[3]" />
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {CATEGORIES.map((cat) => {
          const isSelected = selectedFilter === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedFilter(cat.id)}
              className={`px-4 py-2 rounded-full text-xs font-black shrink-0 transition-all border ${
                isSelected
                  ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00]"
                  : "bg-[#141414] text-[#9A9A9A] border-[#2A2A2A] hover:text-white"
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <div className="bg-[#141414] border border-[#2E2E2E] rounded-3xl p-5 flex items-center justify-between shadow-xl">
        <div>
          <span className="text-xs font-bold text-[#9A9A9A] block">
            {selectedFilter === "all"
              ? "إجمالي مصروفات الشهر"
              : `مصروفات (${CATEGORIES.find((c) => c.id === selectedFilter)?.label})`}
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-black text-white font-display">
              {(selectedFilter === "all" ? total || 0 : filteredTotal).toLocaleString("en-US")}
            </span>
            <span className="text-sm font-black text-[#C4FF00]">ج.م</span>
          </div>
          {selectedFilter !== "all" && (
            <p className="text-[10px] text-[#777777] font-bold mt-1">
              من إجمالي {(total || 0).toLocaleString("en-US")} ج.م
            </p>
          )}
        </div>

        <button
          onClick={() => {
            setTab("voice");
            setShowAddForm(true);
          }}
          className="px-3.5 py-2.5 rounded-2xl bg-[#1D1D1D] border border-[#C4FF00]/40 text-[#C4FF00] text-xs font-black flex items-center gap-1.5 hover:bg-[#C4FF00] hover:text-[#050505] transition-colors"
        >
          <Mic className="w-4 h-4" />
          <span>سجل بالصوت</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <p className="text-xs text-center text-[#9A9A9A] py-8 font-bold">جاري التحميل...</p>
        ) : filteredExpenses.length === 0 ? (
          <div className="bg-[#141414] border border-[#2A2A2A] p-8 rounded-3xl text-center space-y-3">
            <p className="text-sm text-[#9A9A9A] font-bold">مفيش مصاريف مسجلة في التصنيف ده</p>
            <button onClick={() => setShowAddForm(true)} className="btn-primary-orange text-xs px-5 py-2.5">
              + إضافة مصروف الآن
            </button>
          </div>
        ) : (
          filteredExpenses.map((exp) => {
            const catObj = CATEGORIES.find((c) => c.id === exp.category) || CATEGORIES[1];
            const Icon = catObj.icon || ShoppingBag;
            return (
              <div
                key={exp.id}
                className="bg-[#141414] border border-[#2A2A2A] p-3.5 rounded-2xl flex items-center justify-between hover:border-[#3A3A3A] transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl bg-[#1D1D1D] border border-[#2E2E2E] flex items-center justify-center shrink-0 ${catObj.text || "text-[#C4FF00]"}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">{exp.title}</h4>
                    <span className="text-[11px] text-[#888888] font-semibold">{exp.date}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm font-black text-[#C4FF00] font-display">
                    {parseFloat(exp.amount).toLocaleString("en-US")} ج.م
                  </span>
                  <button
                    onClick={() => handleDelete(exp.id)}
                    className="text-[#666666] hover:text-rose-400 transition-colors p-1"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {showAddForm && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#141414] rounded-3xl max-w-sm w-full p-5 space-y-4 border border-[#2E2E2E] shadow-2xl">
            <div className="flex justify-between items-center border-b border-[#242424] pb-3">
              <h3 className="text-sm font-black text-white">إضافة مصروف جديد</h3>
              <div className="flex items-center gap-1 bg-[#0B0B0B] p-1 rounded-xl text-xs font-bold border border-[#242424]">
                <button
                  type="button"
                  onClick={() => setTab("write")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    tab === "write" ? "bg-[#C4FF00] text-[#050505] font-black" : "text-[#9A9A9A]"
                  }`}
                >
                  بالكتابة
                </button>
                <button
                  type="button"
                  onClick={() => setTab("voice")}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    tab === "voice" ? "bg-[#C4FF00] text-[#050505] font-black" : "text-[#9A9A9A]"
                  }`}
                >
                  بالصوت
                </button>
              </div>
            </div>

            {tab === "voice" ? (
              <div className="text-center py-2 space-y-3">
                <button
                  type="button"
                  onClick={toggleSpeechRecognition}
                  className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center shadow-lg transition-all ${
                    isRecording
                      ? "bg-rose-500 text-white animate-pulse ring-8 ring-rose-500/20"
                      : "bg-[#C4FF00] text-[#050505] hover:scale-105"
                  }`}
                >
                  {isRecording ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8 stroke-[2.5]" />}
                </button>

                <p className="text-xs font-bold text-white">
                  {isRecording ? "🔴 جاري الاستماع..." : "اضغط على المايك واتكلم بالمصري"}
                </p>

                {voiceHint && (
                  <p className="text-xs text-[#C4FF00] font-bold bg-[#0B0B0B] border border-[#C4FF00]/30 p-2.5 rounded-xl">
                    {voiceHint}
                  </p>
                )}

                {transcript && (
                  <p className="text-xs text-white bg-[#0B0B0B] p-2 rounded-xl">"{transcript}"</p>
                )}

                <div className="pt-2 border-t border-[#242424]">
                  <span className="text-[10px] font-bold text-[#9A9A9A] block mb-2">
                    أو جرّب جملة سريعة:
                  </span>
                  <div className="flex flex-wrap gap-1.5 justify-center">
                    {[
                      "صرفت 250 جنيه طلبات أونلاين",
                      "دفعت 80 جنيه أوبر ومواصلات",
                      "فاتورة كهربا 320 جنيه",
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => {
                          setTranscript(sample);
                          parseEgyptianSpeech(sample);
                        }}
                        className="text-[10px] font-bold bg-[#1D1D1D] hover:border-[#C4FF00] text-white px-2.5 py-1.5 rounded-full border border-[#2E2E2E]"
                      >
                        🗣️ {sample}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAddExpense} className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#9A9A9A] mb-1">اسم المصروف</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: طلبات أونلاين، بنزين"
                    className="clean-input w-full px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#9A9A9A] mb-1">المبلغ (ج.م)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="clean-input w-full px-3.5 py-2.5 text-base font-black text-[#C4FF00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#9A9A9A] mb-1">التصنيف</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
                  >
                    <option value="food">أكل ومطاعم</option>
                    <option value="transport">مواصلات وبنزين</option>
                    <option value="shopping">تسوق وطلبات أونلاين</option>
                    <option value="entertainment">ترفيه</option>
                    <option value="bills">فواتير</option>
                    <option value="housing">سكن</option>
                    <option value="health">صحة</option>
                    <option value="other">أخرى</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#9A9A9A] mb-1">التاريخ</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="clean-input w-full px-3.5 py-2.5 text-xs font-bold"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button type="submit" disabled={submitting} className="btn-primary-orange flex-1 py-3 text-xs">
                    {submitting ? "جاري الحفظ..." : "حفظ المصروف"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="px-4 bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] py-3 rounded-2xl text-xs font-bold hover:text-white"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}