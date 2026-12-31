export type VideoFormat = "long" | "short";
export type VideoPlatform = "youtube" | "instagram" | "facebook" | "tiktok";
export type VideoStage = "idea" | "packaging" | "script" | "film" | "edit" | "publish";
export type MessageTag = "title" | "hook" | "script" | "broll" | "cta" | "task" | "note";
export type ScriptBlockKind = "hook" | "value" | "proof" | "cta" | "broll";

export interface VideoMessage {
  id: string;
  text: string;
  createdAt: string;
  tag?: MessageTag;
  fromVoice?: boolean;
}

export interface VideoTitleVariant {
  id: string;
  text: string;
  score?: number;
  thumbText?: string;
  thumbBg?: "dark" | "volt" | "slate" | "emerald" | "rose";
  thumbDataUrl?: string;
}

export interface VideoScriptBlock {
  id: string;
  kind: ScriptBlockKind;
  text: string;
  filmed?: boolean;
}

export interface VideoTaskItem {
  id: string;
  text: string;
  done: boolean;
}

export interface VideoPostPublish {
  publishedAt?: string;
  views24h?: string;
  views48h?: string;
  views7d?: string;
  lesson?: string;
}

export interface VideoScheduleInfo {
  kind: "film" | "edit" | "publish";
  date: string;
  time: string;
  leadMinutes: 0 | 15 | 60 | 1440;
  enabled: boolean;
}

export interface VideoWorkspace {
  id: string;
  name: string;
  format: VideoFormat;
  platform: VideoPlatform;
  stage: VideoStage;
  targetAudience: string;
  promise: string;
  approvedTitle: string;
  titleScore?: number;
  titleReasons?: string[];
  altTitles: VideoTitleVariant[];
  activeVariantId?: string;
  hook: string;
  scriptBlocks: VideoScriptBlock[];
  description: string;
  hashtags: string[];
  messages: VideoMessage[];
  tasks: VideoTaskItem[];
  checklist: Record<string, boolean>;
  postPublish: VideoPostPublish;
  schedule?: VideoScheduleInfo;
  sourceRecId?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WinningPillar {
  id: string;
  label: string;
  score: number;
  max: number;
  done: boolean;
  tip: string;
}

export interface ReadinessResult {
  total: number;
  label: string;
  tone: "volt" | "emerald" | "amber" | "rose";
  pillars: WinningPillar[];
  nextMissingTip: string;
  wordCount: number;
  estimatedSeconds: number;
}

export interface ChecklistItemDef {
  id: string;
  phase: "packaging" | "story" | "publish";
  label: string;
  hint: string;
}

export const VIDEO_STAGES: { id: VideoStage; label: string; shortLabel: string }[] = [
  { id: "idea", label: "فكرة", shortLabel: "فكرة" },
  { id: "packaging", label: "تغليف", shortLabel: "تغليف" },
  { id: "script", label: "سكريبت", shortLabel: "سكريبت" },
  { id: "film", label: "تصوير", shortLabel: "تصوير" },
  { id: "edit", label: "مونتاج", shortLabel: "مونتاج" },
  { id: "publish", label: "اتنشر", shortLabel: "منشور" },
];

export const PLATFORM_LABELS_AR: Record<VideoPlatform, string> = {
  youtube: "يوتيوب",
  instagram: "إنستجرام",
  facebook: "فيسبوك",
  tiktok: "تيك توك",
};

export const MESSAGE_TAGS: { id: MessageTag; label: string; hint: string }[] = [
  { id: "title", label: "عنوان", hint: "يتحط كعنوان مقترح" },
  { id: "hook", label: "مقدمة", hint: "أول 5–15 ثانية" },
  { id: "script", label: "سكريبت", hint: "نقطة أو فقرة كلام" },
  { id: "broll", label: "لقطة", hint: "مشهد أو صورة توضيحية" },
  { id: "cta", label: "تفاعل", hint: "سؤال أو طلب اشتراك" },
  { id: "task", label: "مهمة", hint: "تنضاف لقائمة التنفيذ" },
];

export const WINNING_CHECKLIST: ChecklistItemDef[] = [
  // التغليف قبل التصوير
  {
    id: "promise_clear",
    phase: "packaging",
    label: "الفيديو بيوعد بحاجة واحدة واضحة",
    hint: "المشاهد يفهم هيستفيد إيه في ثانيتين",
  },
  {
    id: "title_curiosity",
    phase: "packaging",
    label: "العنوان فيه فضول أو رقم أو فائدة مباشرة",
    hint: "وجاهز يبان كامل على شاشة الموبايل",
  },
  {
    id: "thumb_contrast",
    phase: "packaging",
    label: "نص الصورة المصغّرة قصير (2–5 كلمات)",
    hint: "مبيكررش نفس كلام العنوان",
  },
  // جودة القصة أثناء الفيديو
  {
    id: "hook_fast",
    phase: "story",
    label: "أول 5 ثواني بتدخل في الموضوع فوراً",
    hint: "من غير «أهلاً بيكم في قناة...»",
  },
  {
    id: "payoff_promise",
    phase: "story",
    label: "في مثال حقيقي أو إثبات بصري",
    hint: "رقم، مقارنة، أو لقطة من تجربتك",
  },
  {
    id: "pattern_break",
    phase: "story",
    label: "تغيير شكل أو لقطة كل 30–45 ثانية",
    hint: "علشان المشاهد ميسرحش ويقفل",
  },
  {
    id: "no_fluff",
    phase: "story",
    label: "اتشالت أي مقدمات أو إعادة ملهاش لازمة",
    hint: "كل جملة تقرّب المشاهد للنتيجة",
  },
  // النشر والقياس
  {
    id: "audio_clean",
    phase: "publish",
    label: "الصوت واضح والإضاءة مظبوطة",
    hint: "الصوت أهم من دقة الكاميرا",
  },
  {
    id: "cta_natural",
    phase: "publish",
    label: "نهاية طبيعية بتطلب خطوة واحدة بس",
    hint: "سؤال في الكومنتات أو فيديو تاني مكمل",
  },
  {
    id: "desc_pinned",
    phase: "publish",
    label: "الوصف وأول تعليق مثبّت جاهزين",
    hint: "بالكلمات المفتاحية ورابط الفيديو المكمل",
  },
];

export interface VideoTemplate {
  id: string;
  label: string;
  subtitle: string;
  format: VideoFormat;
  defaultPromise: string;
  defaultHook: string;
  blocks: { kind: ScriptBlockKind; text: string }[];
  defaultTasks: string[];
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: "tutorial",
    label: "شرح عملي",
    subtitle: "خطوات سريعة ونتيجة مضمونة",
    format: "long",
    defaultPromise: "هتتعلم تعمل المهمة دي صح من أول مرة من غير تعقيد",
    defaultHook: "أغلب الناس بتغلط في الخطوة الأولى وبتضيع وقتها — في الدقايق الجاية هوريك الطريقة الأسرع.",
    blocks: [
      { kind: "value", text: "الخطوة 1: الأساس اللي لازم تبدأ بيه قبل أي حاجة" },
      { kind: "broll", text: "اعرض مثال حقيقي على الشاشة (قبل / بعد)" },
      { kind: "value", text: "الخطوة 2: التطبيق العملي بالتفصيل" },
      { kind: "proof", text: "أشهر غلطة بتوقع الناس وإزاي تتفاداها" },
      { kind: "cta", text: "لو طبّقت الخطوة الأولى اكتبلي نتيجتك في الكومنتات" },
    ],
    defaultTasks: ["حضّر لقطة الشاشة/المثال", "اكتب العنوان وقيسه", "صوّر المقدمة مرتين"],
  },
  {
    id: "story",
    label: "قصة / تجربة",
    subtitle: "تحوّل حقيقي + درس واضح",
    format: "long",
    defaultPromise: "الدرس العملي اللي طلعت بيه بعد ما جرّبت ده بنفسي",
    defaultHook: "ده اللي حصل فعلاً لما قررت أجرّب [الموضوع] لمدة [المدة] — والنتيجة ماكنتش متوقعة.",
    blocks: [
      { kind: "value", text: "نقطة البداية: ليه أصلاً قررت أبدأ التجربة؟" },
      { kind: "value", text: "أصعب عقبة واجهتني في النص" },
      { kind: "proof", text: "لحظة التحوّل والأرقام الحقيقية" },
      { kind: "value", text: "الدرس اللي تقدر تطبقه النهاردة" },
      { kind: "cta", text: "لو مكانى كنت هتبدأ بنفس الخطوة ولا لأ؟" },
    ],
    defaultTasks: ["اجمع صور أو سكرين شوت للتجربة", "اختار 3 جمل قوية للمقدمة", "راجع الإيقاع في المونتاج"],
  },
  {
    id: "compare",
    label: "مقارنة / مراجعة",
    subtitle: "قرار سريع ومفيد للمشاهد",
    format: "long",
    defaultPromise: "أنهي اختيار أنسب ليك ومش هيخسّرك وقت أو فلوس",
    defaultHook: "متشتريش / متختارش قبل ما تشوف الفرق الحقيقي بين [أ] و[ب] في 3 نقط بس.",
    blocks: [
      { kind: "value", text: "النقطة 1: الأداء الفعلي في الاستخدام اليومي" },
      { kind: "broll", text: "جدول مقارنة بسيط على الشاشة جنب بعض" },
      { kind: "value", text: "النقطة 2: العيوب اللي محدش بيقولها" },
      { kind: "proof", text: "النقطة 3: السعر مقابل القيمة" },
      { kind: "cta", text: "الخلاصة: اختار [أ] لو إنت... و[ب] لو إنت..." },
    ],
    defaultTasks: ["اكتب جدول المزايا والعيوب", "صوّر لقطات قريبة للمنتج/الأداة", "ثبّت الخلاصة في أول تعليق"],
  },
  {
    id: "short_fast",
    label: "فيديو قصير",
    subtitle: "شورتس / ريلز أقل من 60 ثانية",
    format: "short",
    defaultPromise: "معلومة واحدة مركّزة في أقل من دقيقة",
    defaultHook: "وقف! لو بتعمل [الغلط] ده، الفيديو ده هيوفرلك وقت كبير.",
    blocks: [
      { kind: "value", text: "السبب في جملة واحدة مباشرة" },
      { kind: "broll", text: "لقطة سريعة أو نص كبير على الشاشة" },
      { kind: "proof", text: "البديل الصح اللي يشتغل فوراً" },
      { kind: "cta", text: "احفظ الفيديو عشان ترجعله وقت التنفيذ" },
    ],
    defaultTasks: ["صوّر عمودي (9:16)", "كبّر الخط والترجمة", "اختار أول ثانية تشد العين"],
  },
];

const STORAGE_KEY = "vanta_video_workspaces_v1";

function uid(prefix = "v"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function loadWorkspaces(): VideoWorkspace[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWorkspaces(list: VideoWorkspace[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function getWorkspaceById(id: string): VideoWorkspace | null {
  return loadWorkspaces().find((w) => w.id === id) || null;
}

export function upsertWorkspace(ws: VideoWorkspace): VideoWorkspace[] {
  const list = loadWorkspaces();
  const nextItem: VideoWorkspace = { ...ws, updatedAt: new Date().toISOString() };
  const idx = list.findIndex((w) => w.id === ws.id);
  const next = idx >= 0 ? list.map((w, i) => (i === idx ? nextItem : w)) : [nextItem, ...list];
  saveWorkspaces(next);
  return next;
}

export function deleteWorkspace(id: string): VideoWorkspace[] {
  const next = loadWorkspaces().filter((w) => w.id !== id);
  saveWorkspaces(next);
  return next;
}

export function createWorkspace(options?: {
  name?: string;
  format?: VideoFormat;
  platform?: VideoPlatform;
  approvedTitle?: string;
  titleScore?: number;
  titleReasons?: string[];
  altTitles?: { title: string; score?: number }[];
  hook?: string;
  scriptOutline?: string[];
  sourceRecId?: number;
  templateId?: string;
}): VideoWorkspace {
  const existingList = loadWorkspaces();
  if (options?.sourceRecId !== undefined) {
    const byRec = existingList.find((w) => w.sourceRecId === options.sourceRecId);
    if (byRec) return byRec;
  }
  if (options?.approvedTitle?.trim() && !options?.templateId) {
    const cleanExisting = options.approvedTitle.trim();
    const byTitle = existingList.find((w) => w.approvedTitle.trim() === cleanExisting);
    if (byTitle) return byTitle;
  }

  const now = new Date().toISOString();
  const tpl = options?.templateId
    ? VIDEO_TEMPLATES.find((t) => t.id === options.templateId)
    : undefined;
  const format: VideoFormat = options?.format || tpl?.format || "long";
  const approvedTitle = (options?.approvedTitle || "").trim();
  const name = (options?.name || approvedTitle || tpl?.label || "فيديو جديد").trim();

  const initialMessages: VideoMessage[] = [];
  if (approvedTitle) {
    initialMessages.push({
      id: uid("m"),
      text: approvedTitle,
      createdAt: now,
      tag: "title",
    });
  }
  if (options?.hook || tpl?.defaultHook) {
    initialMessages.push({
      id: uid("m"),
      text: (options?.hook || tpl?.defaultHook || "").trim(),
      createdAt: now,
      tag: "hook",
    });
  }

  const altVariants: VideoTitleVariant[] = [];
  if (approvedTitle) {
    altVariants.push({
      id: uid("t"),
      text: approvedTitle,
      score: options?.titleScore,
      thumbText: extractShortThumbText(approvedTitle),
      thumbBg: "volt",
    });
  }
  (options?.altTitles || []).forEach((cand) => {
    const t = (cand.title || "").trim();
    if (!t || t === approvedTitle) return;
    altVariants.push({
      id: uid("t"),
      text: t,
      score: cand.score,
      thumbText: extractShortThumbText(t),
      thumbBg: "dark",
    });
  });

  const blocks: VideoScriptBlock[] = [];
  if (options?.scriptOutline && options.scriptOutline.length > 0) {
    options.scriptOutline.forEach((step) => {
      const clean = String(step || "").trim();
      if (!clean) return;
      blocks.push({ id: uid("b"), kind: "value", text: clean });
    });
  } else if (tpl) {
    tpl.blocks.forEach((b) => blocks.push({ id: uid("b"), kind: b.kind, text: b.text }));
  }

  const tasks: VideoTaskItem[] = (tpl?.defaultTasks || []).map((t) => ({
    id: uid("k"),
    text: t,
    done: false,
  }));

  const ws: VideoWorkspace = {
    id: uid("vid"),
    name,
    format,
    platform: options?.platform || "youtube",
    stage: approvedTitle ? "packaging" : "idea",
    targetAudience: "",
    promise: tpl?.defaultPromise || "",
    approvedTitle,
    titleScore: options?.titleScore,
    titleReasons: options?.titleReasons,
    altTitles: altVariants,
    activeVariantId: altVariants[0]?.id,
    hook: (options?.hook || tpl?.defaultHook || "").trim(),
    scriptBlocks: blocks,
    description: "",
    hashtags: [],
    messages: initialMessages,
    tasks,
    checklist: {},
    postPublish: {},
    sourceRecId: options?.sourceRecId,
    createdAt: now,
    updatedAt: now,
  };

  upsertWorkspace(ws);
  return ws;
}

export function extractShortThumbText(title: string): string {
  const words = title
    .replace(/[#@|—–\-:()[\]!?؟.,،]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  return words.slice(0, 3).join(" ");
}

/**
 * تخمين حتمي (بدون AI) لأنسب تصنيف لأي رسالة تكتبها أو تسجّلها في غرفة الفيديو
 */
export function suggestMessageTag(text: string): MessageTag {
  const t = text.trim().toLowerCase();
  if (!t) return "note";

  if (/(لقطة|b-roll|broll|صورة|سكرين|فيديو توضيحي|مشهد|زوم|جرافيك|مثال بصري)/.test(t)) {
    return "broll";
  }
  if (/(مهمة|لازم|هعمل|اصور|أصور|منتج|أمنتج|ارفع|أرفع|اشتري|ابعت|جهّز|جهز|todo)/.test(t)) {
    return "task";
  }
  if (/(اشترك|لايك|كومنت|تعليق|شارك|احفظ|شاهد|رابط|الجزء التاني|cta)/.test(t)) {
    return "cta";
  }
  if (/(عنوان|تسمية|ثامبنيل)/.test(t)) {
    return "title";
  }
  if (/(مقدمة|هوك|بداية|أول ثانية|اول ثانيه|وقف!|تخيل|أغلب الناس)/.test(t)) {
    return "hook";
  }
  if (t.length <= 68 && /(\d|إزاي|ازاي|ليه|أفضل|افضل|أقوى|اقوى|خطوات|طريقة|الفرق|غلط|سر|حقيقة|\?)/.test(t)) {
    return "title";
  }
  return "script";
}

export function countArabicWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

/**
 * حساب مدة القراءة التقريبية بالعربي (~135 كلمة في الدقيقة للكلام الطبيعي)
 */
export function formatDurationArabic(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} ث`;
  if (secs === 0) return `${mins} د`;
  return `${mins}:${secs.toString().padStart(2, "0")} د`;
}

/**
 * تقييم حتمي شفاف لمعايير الفيديو الناجح (100 نقطة بدون AI)
 */
export function evaluateVideoReadiness(ws: VideoWorkspace): ReadinessResult {
  const isShort = ws.format === "short";
  const allScriptText = [
    ws.hook,
    ...ws.scriptBlocks.filter((b) => b.kind !== "broll").map((b) => b.text),
  ]
    .join(" ")
    .trim();
  const wordCount = countArabicWords(allScriptText);
  const estimatedSeconds = Math.round((wordCount / 135) * 60);

  // 1. الوعد والجمهور (15)
  let audienceScore = 0;
  if (ws.targetAudience.trim().length >= 3) audienceScore += 7;
  if (ws.promise.trim().length >= 8) audienceScore += 8;
  const pAudience: WinningPillar = {
    id: "audience",
    label: "الجمهور والوعد",
    score: audienceScore,
    max: 15,
    done: audienceScore >= 15,
    tip:
      !ws.promise.trim()
        ? "حدد الوعد اللي الفيديو بيحققه في جملة واحدة"
        : "وضّح مين المشاهد المستهدف",
  };

  // 2. العنوان (20)
  let titleScore = 0;
  const titleLen = ws.approvedTitle.trim().length;
  const minLen = isShort ? 12 : 22;
  const maxLen = isShort ? 60 : 75;
  if (titleLen > 0) titleScore += 8;
  if (titleLen >= minLen && titleLen <= maxLen) titleScore += 5;
  if (ws.titleScore !== undefined) {
    if (ws.titleScore >= 75) titleScore += 7;
    else if (ws.titleScore >= 55) titleScore += 5;
    else titleScore += 2;
  }
  const pTitle: WinningPillar = {
    id: "title",
    label: "قوة العنوان",
    score: titleScore,
    max: 20,
    done: titleScore >= 18,
    tip:
      titleLen === 0
        ? "اعتمد عنوان للفيديو من غرفة التفكير"
        : ws.titleScore === undefined
          ? "اضغط «افحص العنوان» لقياس قوته قبل النشر"
          : titleLen > maxLen
            ? "اختصر العنوان عشان ميُقطعش على الموبايل"
            : "قوّي العنوان برقم أو فضول واضح",
  };

  // 3. الصورة المصغّرة / الغلاف (15)
  const activeVar =
    ws.altTitles.find((t) => t.id === ws.activeVariantId) || ws.altTitles[0];
  const thumbWords = countArabicWords(activeVar?.thumbText || "");
  let thumbScore = 0;
  if (activeVar?.thumbDataUrl) thumbScore += 8;
  if (thumbWords >= 2 && thumbWords <= 5) thumbScore += 7;
  else if (thumbWords === 1 || thumbWords === 6) thumbScore += 4;
  if (!activeVar?.thumbDataUrl && thumbWords >= 2 && thumbWords <= 5) thumbScore += 3;
  thumbScore = Math.min(15, thumbScore);
  const pThumb: WinningPillar = {
    id: "thumb",
    label: "الصورة المصغّرة",
    score: thumbScore,
    max: 15,
    done: thumbScore >= 12,
    tip:
      thumbWords === 0
        ? "اكتب 2–5 كلمات قصيرة للصورة المصغّرة"
        : !activeVar?.thumbDataUrl
          ? "ارفع مسودة صورة لمعاينتها جنب العنوان"
          : "اختصر نص الصورة المصغّرة (2–5 كلمات)",
  };

  // 4. المقدمة / الخطّاف (20)
  const hookWords = countArabicWords(ws.hook);
  let hookScore = 0;
  if (hookWords > 0) hookScore += 10;
  const goodHookRange = isShort
    ? hookWords >= 5 && hookWords <= 28
    : hookWords >= 8 && hookWords <= 50;
  if (goodHookRange) hookScore += 10;
  else if (hookWords > 0) hookScore += 4;
  const pHook: WinningPillar = {
    id: "hook",
    label: "المقدمة (أول 5 ث)",
    score: hookScore,
    max: 20,
    done: hookScore >= 18,
    tip:
      hookWords === 0
        ? "اكتب جملة البداية اللي بتشد المشاهد فوراً"
        : hookWords > (isShort ? 28 : 50)
          ? "المقدمة طويلة شوية — اختصرها عشان متفقدش المشاهد"
          : "زوّد توضيح النتيجة في أول جملة",
  };

  // 5. السكريبت والتنوّع البصري (20)
  const valueCount = ws.scriptBlocks.filter((b) => b.kind === "value" || b.kind === "proof").length;
  const brollCount = ws.scriptBlocks.filter((b) => b.kind === "broll").length;
  let scriptScore = 0;
  if (valueCount >= 1) scriptScore += 7;
  if (valueCount >= 3) scriptScore += 7;
  if (brollCount >= 1) scriptScore += 6;
  const pScript: WinningPillar = {
    id: "script",
    label: "السكريبت واللقطات",
    score: scriptScore,
    max: 20,
    done: scriptScore >= 18,
    tip:
      valueCount === 0
        ? "أضف نقط الكلام الأساسية من الشات"
        : valueCount < 3
          ? "كمّل هيكل الفيديو (3 نقاط أو إثبات على الأقل)"
          : "أضف لقطة بصرية أو مثال يظهر على الشاشة",
  };

  // 6. الدعوة للتفاعل والوصف (10)
  const hasCta = ws.scriptBlocks.some((b) => b.kind === "cta");
  const hasDesc = ws.description.trim().length >= 15 || ws.hashtags.length >= 2;
  let finishScore = 0;
  if (hasCta) finishScore += 5;
  if (hasDesc) finishScore += 5;
  const pFinish: WinningPillar = {
    id: "finish",
    label: "التفاعل والوصف",
    score: finishScore,
    max: 10,
    done: finishScore >= 10,
    tip: !hasCta ? "أضف سؤال أو دعوة تفاعل في النهاية" : "اكتب وصف مختصر أو هاشتاجات",
  };

  const pillars = [pAudience, pTitle, pThumb, pHook, pScript, pFinish];
  const total = Math.min(
    100,
    pillars.reduce((acc, p) => acc + p.score, 0)
  );

  const label =
    total >= 85
      ? "جاهز للتصوير بقوة"
      : total >= 65
        ? "قوي — ناقص رتوش"
        : total >= 40
          ? "في نص التجهيز"
          : "لسه في أول الفكرة";
  const tone: ReadinessResult["tone"] =
    total >= 85 ? "volt" : total >= 65 ? "emerald" : total >= 40 ? "amber" : "rose";

  const firstIncomplete = pillars.find((p) => !p.done);
  const nextMissingTip = firstIncomplete ? firstIncomplete.tip : "كل المعايير مكتملة — صوّر وانطلق!";

  return {
    total,
    label,
    tone,
    pillars,
    nextMissingTip,
    wordCount,
    estimatedSeconds,
  };
}

export function applyTagToWorkspace(ws: VideoWorkspace, text: string, tag: MessageTag): VideoWorkspace {
  const clean = text.trim();
  if (!clean) return ws;

  if (tag === "title") {
    const exists = ws.altTitles.some((t) => t.text === clean);
    const newId = uid("t");
    const nextAlts = exists
      ? ws.altTitles
      : [
          ...ws.altTitles,
          {
            id: newId,
            text: clean,
            thumbText: extractShortThumbText(clean),
            thumbBg: ws.altTitles.length % 2 === 0 ? ("volt" as const) : ("dark" as const),
          },
        ];
    return {
      ...ws,
      approvedTitle: clean,
      titleScore: ws.approvedTitle === clean ? ws.titleScore : undefined,
      titleReasons: ws.approvedTitle === clean ? ws.titleReasons : undefined,
      altTitles: nextAlts,
      activeVariantId: exists
        ? ws.altTitles.find((t) => t.text === clean)?.id
        : newId,
      stage: ws.stage === "idea" ? "packaging" : ws.stage,
    };
  }

  if (tag === "hook") {
    return {
      ...ws,
      hook: clean,
      stage: ws.stage === "idea" ? "script" : ws.stage,
    };
  }

  if (tag === "script" || tag === "broll" || tag === "cta") {
    const kind: ScriptBlockKind =
      tag === "broll" ? "broll" : tag === "cta" ? "cta" : "value";
    return {
      ...ws,
      scriptBlocks: [...ws.scriptBlocks, { id: uid("b"), kind, text: clean }],
      stage: ws.stage === "idea" || ws.stage === "packaging" ? "script" : ws.stage,
    };
  }

  if (tag === "task") {
    return {
      ...ws,
      tasks: [...ws.tasks, { id: uid("k"), text: clean, done: false }],
    };
  }

  return ws;
}

export function buildVideoBriefMarkdown(ws: VideoWorkspace): string {
  const lines: string[] = [];
  lines.push(`🎬 ${ws.approvedTitle || ws.name}`);
  lines.push(`المنصة: ${PLATFORM_LABELS_AR[ws.platform]} · النوع: ${ws.format === "short" ? "قصير" : "طويل"}`);
  if (ws.promise.trim()) lines.push(`الوعد: ${ws.promise.trim()}`);
  if (ws.targetAudience.trim()) lines.push(`الجمهور: ${ws.targetAudience.trim()}`);
  lines.push("");

  if (ws.hook.trim()) {
    lines.push("⚡ المقدمة (أول 5 ثواني):");
    lines.push(ws.hook.trim());
    lines.push("");
  }

  const body = ws.scriptBlocks;
  if (body.length > 0) {
    lines.push("📝 خطة الفيديو والسكريبت:");
    body.forEach((b, i) => {
      const prefix =
        b.kind === "broll" ? "[لقطة]" : b.kind === "cta" ? "[تفاعل]" : b.kind === "proof" ? "[إثبات]" : `${i + 1}.`;
      lines.push(`${prefix} ${b.text}`);
    });
    lines.push("");
  }

  if (ws.description.trim()) {
    lines.push("📄 الوصف:");
    lines.push(ws.description.trim());
  }
  if (ws.hashtags.length > 0) {
    lines.push(ws.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" "));
  }

  return lines.join("\n").trim();
}
