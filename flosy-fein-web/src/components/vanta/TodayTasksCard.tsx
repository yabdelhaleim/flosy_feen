"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { goalApi } from "@/lib/api";
import { Card, PrimaryButton, SecondaryButton, Sheet } from "@/components/ui";
import { Check } from "lucide-react";

export function TodayTasksCard({
  todayTasks,
  hasActiveGoal,
  onUpdated,
  onToast,
}: {
  todayTasks: { completed: number; total: number; items: any[] };
  hasActiveGoal: boolean;
  onUpdated: () => void;
  onToast: (msg: string) => void;
}) {
  const router = useRouter();
  const [selectedTask, setSelectedTask] = useState<any | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const items = todayTasks?.items || [];
  const total = todayTasks?.total ?? 0;
  const completed = todayTasks?.completed ?? 0;

  const handleComplete = async (task: any) => {
    if (busyId || task.status === "completed") return;
    setBusyId(task.id);
    try {
      await goalApi.completeTask(task.id);
      onToast(`+${task.xp_earned || 10} XP`);
      setSelectedTask(null);
      onUpdated();
    } catch (err: any) {
      onToast(err?.message || "تعذر إكمال المهمة");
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
      onToast(err?.message || "تعذر التأجيل");
    } finally {
      setBusyId(null);
    }
  };

  if (!hasActiveGoal) {
    return (
      <Card className="space-y-3">
        <h2 className="text-[15px] font-bold text-[#FFFFFF]">مهمة النهاردة</h2>
        <p className="text-[13px] text-[#9A9A9A]">لسه مختارتش هدف</p>
        <PrimaryButton onClick={() => router.push("/plan")}>اختار هدفك</PrimaryButton>
      </Card>
    );
  }

  return (
    <>
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">مهمة النهاردة</h2>
          <span className="text-[11px] font-semibold text-[#9A9A9A] font-display tabular-nums">
            <bdi>{completed}</bdi> من <bdi>{total}</bdi>
          </span>
        </div>

        {items.length === 0 ? (
          <p className="text-[13px] text-[#9A9A9A]">مفيش مهام النهاردة. خد يوم راحة.</p>
        ) : (
          <div className="divide-y divide-[#2A2A2A]">
            {items.slice(0, 3).map((task: any) => {
              const isDone = task.status === "completed";
              return (
                <div
                  key={task.id}
                  className={`py-2.5 flex items-center justify-between gap-3 transition-opacity duration-150 ${
                    isDone ? "opacity-50" : ""
                  }`}
                >
                  <button
                    type="button"
                    aria-label={`إنهاء ${task.title}`}
                    disabled={isDone || busyId === task.id}
                    onClick={() => handleComplete(task)}
                    className={`w-[24px] h-[24px] rounded-[8px] border flex items-center justify-center shrink-0 transition-colors duration-150 ${
                      isDone
                        ? "bg-[#C4FF00] border-[#C4FF00] text-[#050505]"
                        : "bg-transparent border-[#3A3A3A] hover:border-[#C4FF00]"
                    }`}
                  >
                    {isDone && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => !isDone && setSelectedTask(task)}
                    className="flex-1 min-w-0 text-right"
                  >
                    <p
                      className={`text-[14px] font-semibold truncate ${
                        isDone ? "line-through text-[#9A9A9A]" : "text-[#FFFFFF]"
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-[11px] text-[#9A9A9A]">
                      <bdi>{task.duration_minutes || 10}</bdi> دقايق
                    </p>
                  </button>

                  <span className="text-[12px] font-semibold text-[#C4FF00] font-display tabular-nums shrink-0">
                    <bdi>{task.xp_earned || 10}</bdi> XP
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Sheet
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title={selectedTask?.title || "المهمة"}
      >
        <p className="text-[13px] text-[#9A9A9A]">
          المدة المتوقعة: <bdi>{selectedTask?.duration_minutes || 10}</bdi> دقيقة ·{" "}
          <bdi>{selectedTask?.xp_earned || 10}</bdi> XP
        </p>
        <div className="space-y-2">
          <PrimaryButton
            loading={busyId === selectedTask?.id}
            onClick={() => selectedTask && handleComplete(selectedTask)}
          >
            تم
          </PrimaryButton>
          {selectedTask && (selectedTask.postpone_count ?? 0) < 1 && (
            <SecondaryButton
              disabled={busyId === selectedTask?.id}
              onClick={() => selectedTask && handlePostpone(selectedTask)}
            >
              مش النهاردة (تأجيل لبكرة)
            </SecondaryButton>
          )}
        </div>
      </Sheet>
    </>
  );
}
