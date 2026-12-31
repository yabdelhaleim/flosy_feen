"use client";

import { useState } from "react";
import {
  WINNING_CHECKLIST,
  formatDurationArabic,
  type ReadinessResult,
  type ScriptBlockKind,
  type VideoTitleVariant,
  type VideoWorkspace,
} from "@/lib/videoWorkspace";
import { Badge, BarRow, RingGauge } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { ThumbnailPreviewCard } from "@/components/vanta/videos/ThumbnailPreviewCard";
import { VideoScheduleCard } from "@/components/vanta/videos/VideoScheduleCard";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ListChecks,
  Plus,
  Trash2,
  TrendingUp,
} from "lucide-react";

const BLOCK_META: Record<ScriptBlockKind, { label: string; tone: "volt" | "emerald" | "amber" | "neutral" }> = {
  hook: { label: "مقدمة", tone: "volt" },
  value: { label: "نقطة أساسية", tone: "neutral" },
  proof: { label: "إثبات / مثال", tone: "emerald" },
  broll: { label: "لقطة بصرية", tone: "amber" },
  cta: { label: "دعوة تفاعل", tone: "volt" },
};

const PHASE_LABELS: Record<"packaging" | "story" | "publish", string> = {
  packaging: "١. التغليف قبل التصوير",
  story: "٢. جودة القصة جوه الفيديو",
  publish: "٣. النشر والمتابعة",
};

/**
 * شاشة معايير الفيديو الناجح + التغليف + السكريبت المنظم + قائمة الفحص + متابعة ما بعد النشر
 */
export function StandardsTab({
  ws,
  readiness,
  onChange,
  onScoreVariant,
  scoringId,
  onToast,
}: {
  ws: VideoWorkspace;
  readiness: ReadinessResult;
  onChange: (next: VideoWorkspace) => void;
  onScoreVariant: (v: VideoTitleVariant) => void;
  scoringId?: string | null;
  onToast: (msg: string) => void;
}) {
  const [newTask, setNewTask] = useState("");
  const [newBlockText, setNewBlockText] = useState("");
  const [newBlockKind, setNewBlockKind] = useState<ScriptBlockKind>("value");
  const [hashInput, setHashInput] = useState(ws.hashtags.join(" "));

  const checklistDoneCount = WINNING_CHECKLIST.filter((c) => ws.checklist[c.id]).length;

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= ws.scriptBlocks.length) return;
    const copy = [...ws.scriptBlocks];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    onChange({ ...ws, scriptBlocks: copy });
  };

  const addBlock = () => {
    const clean = newBlockText.trim();
    if (!clean) return;
    onChange({
      ...ws,
      scriptBlocks: [
        ...ws.scriptBlocks,
        { id: `b_${Date.now().toString(36)}`, kind: newBlockKind, text: clean },
      ],
    });
    setNewBlockText("");
  };

  const addTask = () => {
    const clean = newTask.trim();
    if (!clean) return;
    onChange({
      ...ws,
      tasks: [...ws.tasks, { id: `k_${Date.now().toString(36)}`, text: clean, done: false }],
    });
    setNewTask("");
  };

  const saveHashtags = (raw: string) => {
    setHashInput(raw);
    const parsed = raw
      .split(/[\s,،]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 1)
      .map((t) => (t.startsWith("#") ? t : `#${t}`));
    onChange({ ...ws, hashtags: parsed });
  };

  return (
    <div className="space-y-3.5 pb-12">
      {/* ١. بطاقة الجاهزية الشاملة (6 معايير) */}
      <section className="vanta-bento-tile bg-[#141414]">
        <div className="bg-[#C4FF00] text-[#050505] px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <span className="text-[12px] font-bold text-[#050505]/70 block">
              تقييم معايير الفيديو الناجح
            </span>
            <p className="text-[17px] font-bold">{readiness.label}</p>
            <p className="text-[12px] font-semibold text-[#050505]/80 truncate">
              {readiness.wordCount} كلمة · وقت تقريبي {formatDurationArabic(readiness.estimatedSeconds)}
            </p>
          </div>
          <RingGauge
            value={readiness.total}
            max={100}
            size={66}
            strokeWidth={6}
            color="#050505"
            label={String(readiness.total)}
            sublabel="%"
          />
        </div>
        <WaveDivider topColor="#C4FF00" bottomColor="#141414" height={16} parallax />
        <div className="p-4 pt-1 space-y-2.5">
          {readiness.pillars.map((p) => (
            <BarRow
              key={p.id}
              label={p.label}
              value={p.score}
              max={p.max}
              displayValue={`${p.score}/${p.max}`}
              hint={p.done ? undefined : p.tip}
              color={p.done ? "#00BB7F" : p.score > 0 ? "#C4FF00" : "#666666"}
            />
          ))}
        </div>
      </section>

      {/* ١.٥. جدولة ميعاد الفيديو والتذكير */}
      <VideoScheduleCard ws={ws} onChange={onChange} onToast={onToast} />

      {/* ٢. الجمهور والوعد والمقدمة */}
      <section className="vanta-bento-tile bg-[#141414]">
        <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5">
          <h3 className="text-[15px] font-bold text-[#FFFFFF]">أساس الفيديو (قبل ما تكتب سطر)</h3>
          <p className="text-[12px] text-[#9A9A9A]">أي فيديو ناجح بيبدأ بوعد واضح لجمهور محدد</p>
        </div>
        <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />
        <div className="p-4 pt-1 space-y-3">
          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#9A9A9A] block">
              مين المشاهد اللي بتكلمه؟
            </label>
            <input
              type="text"
              value={ws.targetAudience}
              onChange={(e) => onChange({ ...ws, targetAudience: e.target.value })}
              placeholder="مثال: صانع محتوى مبتدئ عنده أقل من 1000 مشترك"
              className="clean-input w-full min-h-[44px] px-3 text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#9A9A9A] block">
              الوعد الأساسي (المشاهد هيطلع بإيه؟)
            </label>
            <input
              type="text"
              value={ws.promise}
              onChange={(e) => onChange({ ...ws, promise: e.target.value })}
              placeholder="مثال: خطة عملية تطلع أول 1000 مشاهدة طبيعية"
              className="clean-input w-full min-h-[44px] px-3 text-[14px]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[#9A9A9A] block">
              المقدمة (أول 5–15 ثانية)
            </label>
            <textarea
              rows={2}
              value={ws.hook}
              onChange={(e) => onChange({ ...ws, hook: e.target.value })}
              placeholder="ادخل في النتيجة أو الفضول مباشرة من غير مقدمات طويلة..."
              className="clean-input w-full p-3 text-[14px] leading-relaxed resize-none"
            />
          </div>
        </div>
      </section>

      {/* ٣. معاينة العنوان والصورة المصغّرة A/B */}
      <ThumbnailPreviewCard
        ws={ws}
        onChange={onChange}
        onScoreVariant={onScoreVariant}
        scoringId={scoringId}
      />

      {/* ٤. هيكل السكريبت واللقطات */}
      <section className="vanta-bento-tile bg-[#141414]">
        <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-[#FFFFFF]">هيكل السكريبت واللقطات</h3>
            <p className="text-[12px] text-[#9A9A9A]">رتّب فقرات الفيديو وأضف لقطات تكسر الملل</p>
          </div>
          <Badge tone="neutral">{ws.scriptBlocks.length} فقرة</Badge>
        </div>
        <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />
        <div className="p-4 pt-1 space-y-2.5">
          {ws.scriptBlocks.map((b, idx) => (
            <div key={b.id} className="rounded-[14px] bg-[#050505] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={BLOCK_META[b.kind].tone}>{BLOCK_META[b.kind].label}</Badge>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="تحريك لأعلى"
                    onClick={() => moveBlock(idx, -1)}
                    disabled={idx === 0}
                    className="w-[36px] h-[36px] rounded-full bg-[#141414] text-[#9A9A9A] disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="تحريك لأسفل"
                    onClick={() => moveBlock(idx, 1)}
                    disabled={idx === ws.scriptBlocks.length - 1}
                    className="w-[36px] h-[36px] rounded-full bg-[#141414] text-[#9A9A9A] disabled:opacity-30 flex items-center justify-center"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="حذف الفقرة"
                    onClick={() =>
                      onChange({
                        ...ws,
                        scriptBlocks: ws.scriptBlocks.filter((x) => x.id !== b.id),
                      })
                    }
                    className="w-[36px] h-[36px] rounded-full bg-[#141414] text-[#9A9A9A] hover:text-[#FF2357] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                value={b.text}
                onChange={(e) =>
                  onChange({
                    ...ws,
                    scriptBlocks: ws.scriptBlocks.map((x) =>
                      x.id === b.id ? { ...x, text: e.target.value } : x
                    ),
                  })
                }
                className="w-full bg-transparent text-[14px] text-[#FFFFFF] leading-relaxed outline-none resize-none"
              />
            </div>
          ))}

          {/* إضافة فقرة جديدة */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(["value", "proof", "broll", "cta"] as ScriptBlockKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setNewBlockKind(k)}
                  className={`min-h-[44px] px-3 rounded-full text-[12px] font-bold shrink-0 ${
                    newBlockKind === k
                      ? "bg-[#C4FF00] text-[#050505]"
                      : "bg-[#050505] text-[#9A9A9A]"
                  }`}
                >
                  {BLOCK_META[k].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newBlockText}
                onChange={(e) => setNewBlockText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addBlock()}
                placeholder="أضف نقطة أو لقطة بصرية..."
                className="clean-input flex-1 min-h-[44px] px-3 text-[14px]"
              />
              <button
                type="button"
                onClick={addBlock}
                aria-label="إضافة فقرة"
                className="min-w-[44px] min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0"
              >
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ٥. قائمة الـ 10 معايير للفيديو الناجح */}
      <section className="vanta-bento-tile bg-[#141414]">
        <div className="bg-[#1D1D1D] px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[#C4FF00]" />
            <div>
              <h3 className="text-[15px] font-bold text-[#FFFFFF]">فحص الجودة (10 معايير)</h3>
              <p className="text-[12px] text-[#9A9A9A]">راجعهم قبل التصوير وبعد المونتاج</p>
            </div>
          </div>
          <Badge tone={checklistDoneCount === WINNING_CHECKLIST.length ? "emerald" : "volt"}>
            {checklistDoneCount}/{WINNING_CHECKLIST.length}
          </Badge>
        </div>
        <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={14} />
        <div className="p-4 pt-1 space-y-4">
          {(["packaging", "story", "publish"] as const).map((phase) => (
            <div key={phase} className="space-y-1.5">
              <p className="text-[12px] font-bold text-[#C4FF00]">{PHASE_LABELS[phase]}</p>
              {WINNING_CHECKLIST.filter((c) => c.phase === phase).map((item) => {
                const checked = Boolean(ws.checklist[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...ws,
                        checklist: { ...ws.checklist, [item.id]: !checked },
                      })
                    }
                    className={`w-full min-h-[48px] px-3 py-2.5 rounded-[12px] flex items-start gap-2.5 text-right transition-colors ${
                      checked ? "bg-[#00BB7F]/10" : "bg-[#050505]"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full mt-0.5 flex items-center justify-center shrink-0 ${
                        checked
                          ? "bg-[#00BB7F] text-[#050505]"
                          : "border border-[#3A3A3A] bg-transparent"
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[13px] font-bold ${
                          checked ? "line-through text-[#9A9A9A]" : "text-[#FFFFFF]"
                        }`}
                      >
                        {item.label}
                      </p>
                      <p className="text-[12px] text-[#9A9A9A]">{item.hint}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </section>

      {/* ٦. مهام التنفيذ الخاصة بالفيديو */}
      <section className="vanta-tonal-card p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-bold text-[#FFFFFF]">مهام تنفيذ الفيديو</h3>
          <span className="text-[12px] font-display font-bold text-[#9A9A9A]">
            {ws.tasks.filter((t) => t.done).length}/{ws.tasks.length}
          </span>
        </div>

        <div className="space-y-1.5">
          {ws.tasks.map((t) => (
            <div
              key={t.id}
              className="rounded-[12px] bg-[#050505] px-3 py-2 flex items-center justify-between gap-2"
            >
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...ws,
                    tasks: ws.tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)),
                  })
                }
                className="flex items-center gap-2.5 flex-1 min-w-0 min-h-[44px] text-right"
              >
                <CheckCircle2
                  className={`w-5 h-5 shrink-0 ${t.done ? "text-[#00BB7F]" : "text-[#3A3A3A]"}`}
                />
                <span
                  className={`text-[14px] font-medium truncate ${
                    t.done ? "line-through text-[#9A9A9A]" : "text-[#FFFFFF]"
                  }`}
                >
                  {t.text}
                </span>
              </button>
              <button
                type="button"
                aria-label="حذف المهمة"
                onClick={() =>
                  onChange({ ...ws, tasks: ws.tasks.filter((x) => x.id !== t.id) })
                }
                className="w-[44px] h-[44px] -m-1.5 flex items-center justify-center text-[#666666] hover:text-[#FF2357] shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTask()}
            placeholder="أضف مهمة (مثال: جهّز الإضاءة، مونتاج)..."
            className="clean-input flex-1 min-h-[44px] px-3 text-[14px]"
          />
          <button
            type="button"
            onClick={addTask}
            aria-label="إضافة مهمة"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </button>
        </div>
      </section>

      {/* ٧. الوصف والهاشتاجات */}
      <section className="vanta-tonal-card p-4 space-y-3">
        <h3 className="text-[15px] font-bold text-[#FFFFFF]">الوصف والهاشتاجات</h3>
        <textarea
          rows={3}
          value={ws.description}
          onChange={(e) => onChange({ ...ws, description: e.target.value })}
          placeholder="ملخص سريع للفيديو + روابط أو فصول زمنية..."
          className="clean-input w-full p-3 text-[14px] leading-relaxed resize-none"
        />
        <input
          type="text"
          value={hashInput}
          onChange={(e) => saveHashtags(e.target.value)}
          placeholder="مثال: #صناعة_المحتوى #يوتيوب #نمو_القناة"
          className="clean-input w-full min-h-[44px] px-3 text-[14px]"
        />
      </section>

      {/* ٨. متابعة الأداء بعد النشر (24 ساعة / 48 ساعة / 7 أيام) */}
      <section className="vanta-tonal-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#C4FF00]" />
          <div>
            <h3 className="text-[15px] font-bold text-[#FFFFFF]">متابعة ما بعد النشر</h3>
            <p className="text-[12px] text-[#9A9A9A]">سجّل المشاهدات عشان تتعلم إيه اللي اشتغل</p>
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] text-[#9A9A9A] block">
            تاريخ النشر (لتفعيل تذكير مراجعة 24س / 48س / 7 أيام تلقائياً)
          </label>
          <input
            type="date"
            value={ws.postPublish.publishedAt ? ws.postPublish.publishedAt.slice(0, 10) : ""}
            onChange={(e) => {
              const dateVal = e.target.value;
              onChange({
                ...ws,
                stage: dateVal ? "publish" : ws.stage,
                postPublish: {
                  ...ws.postPublish,
                  publishedAt: dateVal ? new Date(`${dateVal}T12:00:00`).toISOString() : undefined,
                },
              });
            }}
            className="clean-input w-full min-h-[44px] px-3 text-[13px] font-display"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ["views24h", "بعد 24 ساعة"],
              ["views48h", "بعد 48 ساعة"],
              ["views7d", "بعد 7 أيام"],
            ] as const
          ).map(([field, label]) => (
            <div key={field} className="space-y-1">
              <label className="text-[12px] text-[#9A9A9A] block text-center">{label}</label>
              <input
                type="text"
                inputMode="numeric"
                value={ws.postPublish[field] || ""}
                onChange={(e) =>
                  onChange({
                    ...ws,
                    stage: e.target.value ? "publish" : ws.stage,
                    postPublish: { ...ws.postPublish, [field]: e.target.value },
                  })
                }
                placeholder="—"
                className="clean-input w-full min-h-[44px] px-2 text-center text-[14px] font-display font-bold"
              />
            </div>
          ))}
        </div>
        <input
          type="text"
          value={ws.postPublish.lesson || ""}
          onChange={(e) =>
            onChange({
              ...ws,
              postPublish: { ...ws.postPublish, lesson: e.target.value },
            })
          }
          placeholder="الدرس اللي اتعلمته من الفيديو ده..."
          className="clean-input w-full min-h-[44px] px-3 text-[14px]"
        />
      </section>
    </div>
  );
}
