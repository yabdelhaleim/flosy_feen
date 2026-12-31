"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goalApi } from "@/lib/api";
import { resolveTaskTool } from "@/lib/taskLinks";
import { PrimaryButton, SecondaryButton, Sheet } from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { ArrowLeft, Check } from "lucide-react";

/**
 * كارت مهام مدمج ومقسوم بموجة + زر "ابدأ" يفتح الأداة المناسبة لتنفيذ كل مهمة
 */
export function TodayTasksCard({
  todayTasks,
  hasActiveGoal,
  activeDomain,
  onUpdated,
  onToast,
}: {
  todayTasks: { completed: number; total: number; items: any[] };
  hasActiveGoal: boolean;
  activeDomain?: string | null;
  onUpdated: () => void;
  onToast: (msg: string) => void;
}) {
  const router = useRouter();
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const items = todayTasks?.items || [];
  const total = todayTasks?.total ?? 0;
  const completed = todayTasks?.completed ?? 0;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  const handleComplete = async (task: any) => {
    if (busyId || task.status === "completed") return;
    setBusyId(task.id);
    try {
      await goalApi.completeTask(task.id);
      const pts = task.xp_earned || 10;
      onToast(`ممتاز! أخدت ${pts} نقطة`);
      setSelectedTask(null);
      onUpdated();
    } catch (err: any) {
      onToast(err?.message || "ما قدرناش نسجّل المهمة — جرّب تاني");
    } finally {
      setBusyId(null);
    }
  };

  const handlePostpone = async (task: any) => {
    if (busyId) return;
    setBusyId(task.id);
    try {
      await goalApi.postponeTask(task.id);
      onToast("اتأجلت لبكرة");
      setSelectedTask(null);
      onUpdated();
    } catch (err: any) {
      onToast(err?.message || "تعذر التأجيل — جرّب تاني");
    } finally {
      setBusyId(null);
    }
  };

  if (!hasActiveGoal) {
    return (
      <section className="vanta-bento-tile bg-[#141414] flex items-center justify-between gap-3 px-4 py-3.5 animate-rise stagger-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">مهمة النهاردة</h2>
          <p className="text-[12px] text-[#9A9A9A] truncate">اختار هدف وتطلعلك مهمة كل يوم</p>
        </div>
        <button
          type="button"
          onClick={() => router.push("/plan/new")}
          className="min-h-[44px] px-4 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[13px] font-bold shrink-0"
        >
          ابدأ
        </button>
      </section>
    );
  }

  const selectedTool = selectedTask ? resolveTaskTool(selectedTask.title, activeDomain) : null;

  return (
    <>
      <section className="vanta-bento-tile bg-[#141414] animate-rise stagger-3">
        <div className="bg-[#1D1D1D] px-4 pt-3 pb-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-[#FFFFFF]">مهمة النهاردة</h2>
            <span className="text-[12px] font-bold font-display tabular-nums text-[#9A9A9A]">
              <bdi className="text-[#C4FF00]">{completed}</bdi> / <bdi>{total}</bdi>
            </span>
          </div>
          {total > 0 && (
            <div className="w-full h-[4px] bg-[#2A2A2A] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#C4FF00] rounded-full transition-all duration-500 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>

        <WaveDivider topColor="#1D1D1D" bottomColor="#141414" height={12} />

        <div className="bg-[#141414] px-4 pb-3 pt-0.5">
          {items.length === 0 ? (
            <p className="text-[14px] text-[#9A9A9A] py-1">
              مفيش مهام مجدولة النهاردة — استريح أو جهّز فكرة الفيديو الجاي.
            </p>
          ) : (
            <div className="divide-y divide-[#2A2A2A]/60">
              {items.slice(0, 3).map((task: any) => {
                const isDone = task.status === "completed";
                const tool = !isDone ? resolveTaskTool(task.title, activeDomain) : null;
                return (
                  <div
                    key={task.id}
                    className={`py-1.5 first:pt-0 last:pb-0 flex items-center gap-1.5 transition-opacity duration-150 ${
                      isDone ? "opacity-45" : ""
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={`إنهاء ${task.title}`}
                      disabled={isDone || busyId === task.id}
                      onClick={() => handleComplete(task)}
                      className="w-[44px] h-[44px] -mr-2 flex items-center justify-center shrink-0 active:scale-90 transition-transform"
                    >
                      <span
                        className={`w-[22px] h-[22px] rounded-full flex items-center justify-center transition-colors duration-150 ${
                          isDone
                            ? "bg-[#C4FF00] text-[#050505]"
                            : "border-[1.8px] border-[#3A3A3A]"
                        }`}
                      >
                        {isDone && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => !isDone && setSelectedTask(task)}
                      className="flex-1 min-w-0 min-h-[44px] text-right flex flex-col justify-center"
                    >
                      <p
                        className={`text-[15px] font-medium truncate ${
                          isDone ? "line-through text-[#9A9A9A]" : "text-[#FFFFFF]"
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-[12px] font-medium text-[#9A9A9A]">
                        <bdi>{task.duration_minutes || 10}</bdi> دقيقة · +
                        <bdi>{task.xp_earned || 10}</bdi> نقطة
                      </p>
                    </button>

                    {tool ? (
                      <Link
                        href={tool.href}
                        className="min-h-[36px] px-3 rounded-full bg-[#1D1D1D] text-[#C4FF00] text-[12px] font-bold flex items-center gap-1 shrink-0"
                      >
                        <span>ابدأ</span>
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </Link>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <Sheet
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask?.title || "المهمة"}
      >
        <p className="text-[15px] text-[#9A9A9A]">
          المدة المتوقعة: <bdi>{selectedTask?.duration_minutes || 10}</bdi> دقيقة ·{" "}
          <bdi>{selectedTask?.xp_earned || 10}</bdi> نقطة
        </p>
        <div className="space-y-2.5">
          {selectedTool && (
            <SecondaryButton
              className="rounded-full"
              onClick={() => {
                setSelectedTask(null);
                router.push(selectedTool.href);
              }}
            >
              <span>{selectedTool.label}</span>
              <ArrowLeft className="w-4 h-4" />
            </SecondaryButton>
          )}
          <PrimaryButton
            className="rounded-full"
            loading={busyId === selectedTask?.id}
            onClick={() => selectedTask && handleComplete(selectedTask)}
          >
            خلّصت المهمة
          </PrimaryButton>
          {selectedTask && (selectedTask.postpone_count ?? 0) < 1 && (
            <SecondaryButton
              className="rounded-full"
              disabled={busyId === selectedTask?.id}
              onClick={() => selectedTask && handlePostpone(selectedTask)}
            >
              أجّلها لبكرة
            </SecondaryButton>
          )}
        </div>
      </Sheet>
    </>
  );
}
