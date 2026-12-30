export interface DomainMeta {
  id: "content" | "coding" | "business" | "study" | "fitness" | "finance" | "general";
  label: string;
  shortLabel: string;
  icon: string;
  presetTitle: string;
  supportsCopilot: boolean;
  defaultObjective?: string;
  sourcePlaceholder?: string;
  defaultGain?: string;
}

export const DOMAIN_LIST: DomainMeta[] = [
  {
    id: "content",
    label: "صناعة محتوى",
    shortLabel: "محتوى",
    icon: "🎬",
    presetTitle: "الوصول لأول 1,000 مشترك على يوتيوب",
    supportsCopilot: true,
    defaultObjective: "subscribers",
    sourcePlaceholder: "@handle أو رابط قناة اليوتيوب",
    defaultGain: "1000",
  },
  {
    id: "coding",
    label: "برمجة وتطوير",
    shortLabel: "برمجة",
    icon: "💻",
    presetTitle: "إطلاق مشروع برمجي متكامل",
    supportsCopilot: true,
    defaultObjective: "commits",
    sourcePlaceholder: "اسم المستخدم على GitHub",
    defaultGain: "50",
  },
  {
    id: "business",
    label: "بيزنس ومشاريع",
    shortLabel: "بيزنس",
    icon: "💼",
    presetTitle: "تحقيق أول مبيعات للمتجر الإلكتروني",
    supportsCopilot: true,
    defaultObjective: "revenue",
    sourcePlaceholder: "اسم المشروع أو المتجر",
    defaultGain: "10000",
  },
  {
    id: "study",
    label: "مذاكرة وكورسات",
    shortLabel: "مذاكرة",
    icon: "📚",
    presetTitle: "إتقان كورس كامل مع المراجعة",
    supportsCopilot: true,
    defaultObjective: "lessons",
    sourcePlaceholder: "اسم الكورس أو المادة",
    defaultGain: "20",
  },
  {
    id: "finance",
    label: "ادخار واستثمار",
    shortLabel: "مالي",
    icon: "💰",
    presetTitle: "بناء صندوق طوارئ 15,000 ج.م",
    supportsCopilot: true,
    defaultObjective: "savings",
    sourcePlaceholder: "اسم خطة الادخار",
    defaultGain: "15000",
  },
  {
    id: "fitness",
    label: "رياضة وصحة",
    shortLabel: "رياضة",
    icon: "🏋️",
    presetTitle: "الالتزام بالتمرين 4 أسابيع",
    supportsCopilot: false,
  },
];

export const DOMAIN_MAP: Record<string, DomainMeta> = DOMAIN_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {
    general: {
      id: "general",
      label: "هدف عام",
      shortLabel: "عام",
      icon: "🎯",
      presetTitle: "إنجاز مهمتي الشخصية",
      supportsCopilot: false,
    },
  } as Record<string, DomainMeta>
);

export function getDomainMeta(domain?: string): DomainMeta {
  return DOMAIN_MAP[domain || "general"] || DOMAIN_MAP.general;
}

/**
 * تنسيق التاريخ بالتوقيت المحلي YYYY-MM-DD لتجنب خطأ فرق التوقيت مع UTC
 */
export function toLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
