export interface TaskToolLink {
  label: string;
  href: string;
}

/**
 * حلقة وصل حتمية (بدون AI) تربط أي مهمة يومية بالأداة اللي تساعد المستخدم ينفّذها فوراً
 */
export function resolveTaskTool(title?: string | null, domain?: string | null): TaskToolLink | null {
  const raw = String(title || "").toLowerCase();
  if (!raw) return null;

  if (/(عنوان|ثامبنيل|صورة مصغ|ctr|تسمية|صياغة)/.test(raw)) {
    return { label: "افحص العنوان", href: "/channel?tab=checker&mode=title" };
  }
  if (/(منافس|رادار|فجوة)/.test(raw)) {
    return { label: "شوف المنافسين", href: "/channel?tab=growth" };
  }
  if (/(فكرة|موضوع|ترند|بحث|محتوى|خطة فيديو)/.test(raw)) {
    return { label: "هات أفكار", href: "/channel?tab=ideas" };
  }
  if (/(سكريبت|هوك|سيناريو|تصوير|مونتاج|حلقة|مقدمة)/.test(raw)) {
    return { label: "غرفة الفيديو", href: "/videos" };
  }
  if (/(مذاكرة|درس|محاضرة|كورس|مراجعة|تلخيص)/.test(raw) || domain === "study") {
    return { label: "افتح الملخص", href: "/plan#study" };
  }
  if (/(تحليل|أرقام|إحصاء|تقرير|مشاهدات|أداء|مراقبة|نشر|فيديو)/.test(raw) || domain === "content") {
    return { label: "افتح قناتي", href: "/channel" };
  }

  return null;
}

/**
 * يستخرج أفضل كلمة بحث قصيرة من عنوان فيديو لعمل فكرة مشابهة مباشرة
 */
export function extractQuickTopic(title?: string | null): string {
  const cleaned = String(title || "")
    .replace(/[#@|—–\-:()[\]!?؟.,،]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  const stopWords = new Set(["في", "من", "على", "إلى", "عن", "مع", "هذا", "هذه", "كيف", "لماذا", "أفضل", "أقوى", "جديد", "فيديو", "شرح", "طريق", "طريقة", "إزاي", "ازاي", "ليه", "ايه", "إيه", "و", "أو", "اللي", "ده", "دي"]);
  const words = cleaned.split(" ").filter((w) => w.length >= 3 && !stopWords.has(w));
  return words.slice(0, 3).join(" ") || cleaned.split(" ").slice(0, 3).join(" ");
}
