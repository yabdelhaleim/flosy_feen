"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { dashboardApi, goalApi, copilotApi, getUser, profileApi } from "@/lib/api";
import { getDomainMeta, toLocalDateString } from "@/lib/vanta";
import AppLogo from "@/components/AppLogo";
import {
  Wallet,
  Pencil,
  Bell,
  Calendar,
  User,
  Smartphone,
  X,
  CheckCircle2,
  Target,
  ArrowUpRight,
  ChevronLeft,
  Flame,
  AlertTriangle,
  Bot,
  Mic,
} from "lucide-react";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [goalStats, setGoalStats] = useState<any>(null);
  const [leadCampaign, setLeadCampaign] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<"both" | "installments" | "expenses">("both");

  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [browserNotificationsEnabled, setBrowserNotificationsEnabled] = useState(false);

  const [showSalaryModal, setShowSalaryModal] = useState(false);
  const [newSalary, setNewSalary] = useState("");
  const [newSalaryDay, setNewSalaryDay] = useState("25");
  const [updatingSalary, setUpdatingSalary] = useState(false);
  const [completingHomeTask, setCompletingHomeTask] = useState(false);

  const requestBrowserNotifications = async () => {
    if (!("Notification" in window)) {
      alert("المتصفح الحالي لا يدعم إشعارات سطح المكتب/الموبايل.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        setBrowserNotificationsEnabled(true);
        new Notification("VANTA 🔔", {
          body: "تم تفعيل الإشعارات بنجاح! سننبهك قبل ميعاد كل قسط بيومين.",
          icon: "/icons/icon-192.png",
        });
        alert("تم تفعيل الإشعارات بنجاح! 🔔");
      } else {
        alert("تم رفض إذن الإشعارات من إعدادات المتصفح.");
      }
    } catch (e) {
      console.error(e);
    }
  };

  const loadData = async () => {
    try {
      const currentUser = getUser();
      if (!currentUser) {
        router.push("/auth/login");
        return;
      }
      setUser(currentUser);

      const [data, goalsRes, campaignsRes] = await Promise.all([
        dashboardApi.getSummary(),
        goalApi.getDashboard().catch(() => null),
        copilotApi.getCampaigns().catch(() => []),
      ]);
      setSummary(data);
      setGoalStats(goalsRes);
      setLeadCampaign(campaignsRes?.[0] ?? null);
      if (data?.salary?.amount) setNewSalary(data.salary.amount.toString());
      if (data?.salary?.day) setNewSalaryDay(data.salary.day.toString());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUpdateSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    setUpdatingSalary(true);
    try {
      await profileApi.update({
        salary_amount: parseFloat(newSalary) || 0,
        salary_day: parseInt(newSalaryDay) || 25,
      });
      setShowSalaryModal(false);
      await loadData();
    } catch (err: any) {
      alert(err.message || "فشل تحديث المرتب");
    } finally {
      setUpdatingSalary(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex flex-col items-center justify-center p-6 select-none">
        <Image
          src="/vanta-logo.jpg"
          alt="VANTA"
          width={96}
          height={96}
          className="w-24 h-24 rounded-3xl object-cover border border-[#2A2A2A] mb-4 animate-pulse"
          priority
        />
        <div className="w-8 h-8 border-2 border-[#222222] border-t-[#C4FF00] rounded-full animate-spin mb-3" />
        <p className="text-xs font-extrabold tracking-widest text-[#C4FF00] uppercase">
          LOADING DASHBOARD...
        </p>
      </div>
    );
  }

  const handleCompleteTodayTask = async (taskId: number) => {
    setCompletingHomeTask(true);
    try {
      await goalApi.completeTask(taskId);
      await loadData();
    } catch (err) {
      console.error(err);
    } finally {
      setCompletingHomeTask(false);
    }
  };

  let currentRemaining = summary?.remaining?.both ?? 0;
  let remainingLabel = "بعد خصم المصروفات والأقساط";

  if (filterType === "expenses") {
    currentRemaining = summary?.remaining?.expenses_only ?? 0;
    remainingLabel = "بعد خصم المصروفات فقط";
  } else if (filterType === "installments") {
    currentRemaining = summary?.remaining?.installments_only ?? 0;
    remainingLabel = "بعد خصم الأقساط فقط";
  }

  const comparisonPercent = Number(summary?.expenses?.comparison_percentage ?? 0);
  const upcomingItem = summary?.upcoming_installments?.[0];
  const overdueInstallmentsCount = Number(summary?.installments?.overdue_count ?? 0);
  const overdueInstallmentsTotal = Number(summary?.installments?.overdue_total ?? 0);
  const todayStr = toLocalDateString();

  const todayTasks = goalStats?.today_tasks ?? [];
  const pendingTasks = todayTasks.filter((t: any) => t.status !== "completed");
  const firstPendingTask = pendingTasks[0];
  const overdueTasksCount = pendingTasks.filter(
    (t: any) => t.scheduled_date && t.scheduled_date < todayStr
  ).length;
  const hasAnyGoals = (goalStats?.goals?.length ?? 0) > 0;
  const todayGoalTasksCount = todayTasks.length;
  const streakDays = goalStats?.stats?.streak ?? 0;
  const salaryAmount = Number(summary?.salary?.amount ?? 0);

  const realAlertsCount =
    (overdueInstallmentsCount > 0 ? 1 : 0) +
    (upcomingItem ? 1 : 0) +
    (overdueTasksCount > 0 ? 1 : 0) +
    (salaryAmount === 0 ? 1 : 0);

  const firstDomainMeta = firstPendingTask
    ? getDomainMeta(firstPendingTask.goal?.domain)
    : null;

  return (
    <div className="flex-1 flex flex-col bg-[#050505] text-white min-h-screen pb-28 px-4 pt-5 space-y-4 select-none relative overflow-hidden">
      {/* خطوط نيون ديكورية خفيفة */}
      <div className="pointer-events-none fixed top-20 -left-12 w-48 h-[1px] bg-[#C4FF00]/30 rotate-[25deg]" />

      {/* 1. شريط البراند الاحترافي VANTA */}
      <div className="flex items-center justify-between pb-1">
        <AppLogo size="sm" showWordmark={true} />

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowNotificationsModal(true)}
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white relative hover:border-[#C4FF00] transition-colors"
            title="تنبيهات المساعد"
          >
            <Bell className="w-4.5 h-4.5" />
            {realAlertsCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-[#C4FF00] text-[#050505] text-[10px] font-black rounded-full flex items-center justify-center">
                {realAlertsCount}
              </span>
            )}
          </button>

          <Link
            href="/profile"
            className="h-10 px-3 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center gap-1.5 text-white hover:border-[#C4FF00] transition-colors"
          >
            <User className="w-4 h-4 text-[#C4FF00]" />
            <span className="text-[11px] font-bold">حسابي</span>
          </Link>
        </div>
      </div>

      {/* تحية المساعد */}
      <div className="flex items-center justify-between px-1">
        <div>
          <h1 className="text-xl font-black text-white">
            أهلاً، <span className="text-[#C4FF00]">{user?.name?.split(" ")[0] || "يوسف"}</span> 👋
          </h1>
          <p className="text-[11px] font-semibold text-[#9A9A9A] mt-0.5">
            ملخص وضعك المالي ومهمتك الأهم اليوم
          </p>
        </div>
        <Link
          href="/expenses?action=voice"
          className="px-3 py-2 rounded-2xl bg-[#141414] border border-[#C4FF00]/40 hover:border-[#C4FF00] text-[#C4FF00] text-[11px] font-black flex items-center gap-1.5 shrink-0"
        >
          <Mic className="w-3.5 h-3.5" />
          <span>مصروف صوتي</span>
        </Link>
      </div>

      {/* تنبيه ذكي فوري حسب أولوية الحالة */}
      {salaryAmount === 0 ? (
        <button
          onClick={() => setShowSalaryModal(true)}
          className="w-full text-right bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5">
            <Wallet className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-xs font-bold text-amber-200">
              حدد مرتبك الشهري ليحسب لك المساعد المتبقي بدقة
            </p>
          </div>
          <span className="text-[11px] font-black text-[#C4FF00] shrink-0">تحديد الآن</span>
        </button>
      ) : overdueInstallmentsCount > 0 ? (
        <Link
          href="/installments"
          className="bg-rose-500/10 border border-rose-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <p className="text-xs font-bold text-rose-200">
              تنبيه: لديك {overdueInstallmentsCount} قسط متأخر بقيمة{" "}
              {overdueInstallmentsTotal.toLocaleString("en-US")} ج.م
            </p>
          </div>
          <ChevronLeft className="w-4 h-4 text-rose-400 shrink-0" />
        </Link>
      ) : overdueTasksCount > 0 ? (
        <Link
          href="/goals"
          className="bg-amber-500/10 border border-amber-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2.5">
            <Target className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-xs font-bold text-amber-200">
              عندك {overdueTasksCount} مهام متأخرة من أيام فاتت — اضغط لإعادة توزيعها بدون ضغط
            </p>
          </div>
          <ChevronLeft className="w-4 h-4 text-amber-400 shrink-0" />
        </Link>
      ) : null}

      {/* 2. كارت الصافي المتبقي (Hero Balance Card) — التصميم الضخم الواضح */}
      <div className="bg-[#141414] border border-[#2E2E2E] rounded-3xl p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 left-0 h-1 bg-[#C4FF00]" />
        <div className="flex justify-between items-start mb-3">
          <div>
            <span className="text-xs font-bold text-[#9A9A9A] block">المتبقي من المرتب</span>
            <p className="text-[11px] font-bold text-[#C4FF00] mt-0.5">{remainingLabel}</p>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-[#C4FF00]/15 border border-[#C4FF00]/30 flex items-center justify-center text-[#C4FF00]">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="flex items-baseline gap-2 my-2">
          <span className="text-4xl font-black tracking-tight text-white font-display">
            {currentRemaining.toLocaleString("en-US")}
          </span>
          <span className="text-sm font-black text-[#C4FF00]">ج.م</span>
        </div>

        {/* المرتب الشهري مدمج بأناقة */}
        <div className="mt-4 pt-3.5 border-t border-[#242424] flex items-center justify-between">
          <div>
            <span className="text-[11px] text-[#9A9A9A] font-bold block">المرتب الشهري</span>
            <span className="text-sm font-black text-white font-display">
              {(summary?.salary?.amount ?? 0).toLocaleString("en-US")} ج.م
            </span>
            <span className="text-[10px] text-[#777777] mr-2">
              (يوم القبض {summary?.salary?.day ?? 25})
            </span>
          </div>

          <button
            onClick={() => setShowSalaryModal(true)}
            className="px-3 py-1.5 rounded-xl bg-[#1D1D1D] border border-[#2E2E2E] hover:border-[#C4FF00] text-xs font-bold text-white flex items-center gap-1.5 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5 text-[#C4FF00]" />
            <span>تعديل</span>
          </button>
        </div>
      </div>

      {/* 3. أزرار الفلتر الواضحة (النشط بلون نيون وأسود!) */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { key: "both", title: "الكل معاً" },
          { key: "installments", title: "الأقساط فقط" },
          { key: "expenses", title: "المصروفات فقط" },
        ].map((tab) => {
          const active = filterType === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setFilterType(tab.key as any)}
              className={`py-2.5 px-2 rounded-2xl text-xs font-black transition-all border ${
                active
                  ? "bg-[#C4FF00] text-[#050505] border-[#C4FF00] shadow-[0_0_16px_rgba(196,255,0,0.25)]"
                  : "bg-[#141414] text-[#9A9A9A] border-[#2A2A2A] hover:text-white"
              }`}
            >
              {tab.title}
            </button>
          );
        })}
      </div>

      {/* 4. كارت الربط المباشر بـ «مهمتك الآن» */}
      <div className="bg-[#141414] border border-[#C4FF00]/40 rounded-3xl p-4 shadow-lg space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-white">
                  {firstPendingTask ? "مهمتك الآن" : hasAnyGoals ? "مهام اليوم مكتملة 🎉" : "ابدأ رحلة أهدافك"}
                </h3>
                {streakDays > 0 && (
                  <span className="text-[10px] font-black bg-[#1D1D1D] text-[#C4FF00] px-2 py-0.5 rounded-full flex items-center gap-1 border border-[#2E2E2E]">
                    <Flame className="w-3 h-3" /> {streakDays} يوم
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#9A9A9A] font-semibold mt-0.5">
                {firstPendingTask
                  ? `${firstDomainMeta?.icon || "🎯"} ${firstPendingTask.goal?.title || "هدف نشط"} · ${firstPendingTask.duration_minutes || 20} دقيقة · +${firstPendingTask.xp_earned || 10} XP`
                  : hasAnyGoals
                    ? "عاش! أنجزت مهامك — تقدر تراجع خطة النمو والأدوات"
                    : "اختر مجالك والخطة هتنزل تلقائياً في ٣٠ ثانية"}
              </p>
            </div>
          </div>
          <Link
            href={hasAnyGoals ? "/goals" : "/goals/new"}
            className="text-[11px] font-black text-[#C4FF00] flex items-center gap-0.5 hover:underline shrink-0"
          >
            <span>{hasAnyGoals ? "كل المهام" : "ابدأ الآن"}</span>
            <ChevronLeft className="w-4 h-4" />
          </Link>
        </div>

        {firstPendingTask ? (
          <div className="bg-[#050505] border border-[#2A2A2A] rounded-2xl p-3 flex items-center justify-between gap-2">
            <p className="text-xs font-black text-white truncate flex-1">
              {firstPendingTask.title}
            </p>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => handleCompleteTodayTask(firstPendingTask.id)}
                disabled={completingHomeTask}
                className="bg-[#C4FF00] text-[#050505] px-3 py-1.5 rounded-xl text-[11px] font-black active:scale-95 transition-transform disabled:opacity-60"
              >
                {completingHomeTask ? "..." : "تم ✓"}
              </button>
              <Link
                href="/goals"
                className="bg-[#1D1D1D] border border-[#2A2A2A] text-white px-2.5 py-1.5 rounded-xl text-[11px] font-bold hover:border-[#C4FF00]"
              >
                افتح
              </Link>
            </div>
          </div>
        ) : !hasAnyGoals ? (
          <Link
            href="/goals/new"
            className="block w-full text-center bg-[#C4FF00] text-[#050505] py-2.5 rounded-2xl text-xs font-black shadow-[0_0_16px_rgba(196,255,0,0.2)]"
          >
            + أنشئ هدفك الأول مع مدير النمو
          </Link>
        ) : (
          <div className="flex items-center justify-between bg-[#050505] border border-[#2A2A2A] rounded-2xl px-3 py-2 text-[11px]">
            <span className="text-[#9A9A9A] font-bold">
              أنهيت مهام اليوم بنجاح ✅
            </span>
            <Link href="/goals/copilot" className="text-[#C4FF00] font-black">
              خطة النمو والأدوات ←
            </Link>
          </div>
        )}

        {leadCampaign && (
          <Link
            href="/goals/copilot"
            className="flex items-center justify-between bg-[#0B0B0B] border border-[#242424] hover:border-[#C4FF00]/50 rounded-2xl px-3 py-2 text-[11px] transition-colors"
          >
            <span className="text-[#9A9A9A] font-bold flex items-center gap-1.5 truncate">
              <Bot className="w-3.5 h-3.5 text-[#C4FF00] shrink-0" />
              <span className="truncate">مدير النمو: {leadCampaign.campaign?.title}</span>
            </span>
            <span className="text-[#C4FF00] font-black font-display shrink-0">
              {leadCampaign.progress_pct ?? 0}%
            </span>
          </Link>
        )}
      </div>

      {/* 5. إجمالي المصروفات والأقساط القادمة */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/expenses"
          className="bg-[#141414] border border-[#2A2A2A] hover:border-[#3A3A3A] rounded-3xl p-4 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-[#9A9A9A]">مصروفات الشهر</span>
            <ArrowUpRight className="w-4 h-4 text-[#C4FF00]" />
          </div>
          <div>
            <p className="text-2xl font-black text-white font-display">
              {(summary?.expenses?.total ?? 0).toLocaleString("en-US")}
            </p>
            <p className="text-[11px] font-bold text-[#9A9A9A] mt-0.5">
              ج.م ·{" "}
              <span
                className={
                  comparisonPercent > 0
                    ? "text-rose-400"
                    : comparisonPercent < 0
                      ? "text-emerald-400"
                      : "text-[#9A9A9A]"
                }
              >
                {comparisonPercent > 0
                  ? `+${comparisonPercent}% عن السابق`
                  : comparisonPercent < 0
                    ? `${comparisonPercent}% وفر 🎉`
                    : "نفس الشهر السابق"}
              </span>
            </p>
          </div>
        </Link>

        <Link
          href="/installments"
          className="bg-[#141414] border border-[#2A2A2A] hover:border-[#3A3A3A] rounded-3xl p-4 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-[#9A9A9A]">القسط القادم</span>
            <Calendar className="w-4 h-4 text-[#C4FF00]" />
          </div>
          <div>
            <p className="text-sm font-black text-white truncate">
              {upcomingItem?.title || "لا يوجد أقساط قادمة"}
            </p>
            <p className="text-[11px] font-bold text-[#C4FF00] mt-1 font-display">
              {upcomingItem
                ? `${Number(upcomingItem.amount || 0).toLocaleString("en-US")} ج.م · ${upcomingItem.due_date}`
                : "مجدول تمام ✅"}
            </p>
          </div>
        </Link>
      </div>

      {/* Modal تعديل المرتب */}
      {showSalaryModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#141414] rounded-3xl max-w-sm w-full p-6 space-y-4 border border-[#2E2E2E] shadow-2xl">
            <h3 className="text-base font-black text-white">تعديل بيانات المرتب 💰</h3>
            <form onSubmit={handleUpdateSalary} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
                  قيمة المرتب الشهري (ج.م)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={newSalary}
                  onChange={(e) => setNewSalary(e.target.value)}
                  placeholder="مثال: 15000"
                  className="clean-input w-full px-4 py-3 text-sm font-black text-[#C4FF00]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
                  يوم القبض في الشهر (1 - 31)
                </label>
                <input
                  type="number"
                  min="1"
                  max="31"
                  required
                  value={newSalaryDay}
                  onChange={(e) => setNewSalaryDay(e.target.value)}
                  className="clean-input w-full px-4 py-3 text-sm font-bold text-white"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={updatingSalary}
                  className="btn-primary-orange flex-1 py-3 rounded-2xl text-xs"
                >
                  {updatingSalary ? "جاري الحفظ..." : "حفظ التعديل"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSalaryModal(false)}
                  className="px-4 bg-[#1D1D1D] border border-[#2E2E2E] text-[#9A9A9A] py-3 rounded-2xl text-xs font-bold hover:text-white"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة الإشعارات */}
      {showNotificationsModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#141414] rounded-3xl max-w-sm w-full p-5 space-y-4 border border-[#2E2E2E] shadow-2xl">
            <div className="flex justify-between items-center border-b border-[#242424] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#C4FF00]/15 flex items-center justify-center text-[#C4FF00]">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">الإشعارات والتنبيهات</h3>
                  <p className="text-[10px] text-[#9A9A9A]">تنبيهات الأقساط والميزانية</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowNotificationsModal(false)}
                className="w-8 h-8 rounded-full bg-[#1D1D1D] flex items-center justify-center text-[#9A9A9A] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {overdueInstallmentsCount > 0 && (
                <Link
                  href="/installments"
                  onClick={() => setShowNotificationsModal(false)}
                  className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/35 flex items-start gap-3"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-white">أقساط متأخرة ({overdueInstallmentsCount})</h4>
                    <p className="text-[11px] text-rose-200 mt-0.5">
                      بإجمالي {overdueInstallmentsTotal.toLocaleString("en-US")} ج.م — اضغط للمراجعة والدفع.
                    </p>
                  </div>
                </Link>
              )}

              {upcomingItem && (
                <Link
                  href="/installments"
                  onClick={() => setShowNotificationsModal(false)}
                  className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#242424] flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-xl bg-[#C4FF00] text-[#050505] flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">القسط القادم: {upcomingItem.title}</h4>
                    <p className="text-[11px] text-[#9A9A9A] mt-0.5">
                      المبلغ: {Number(upcomingItem.amount || 0).toLocaleString("en-US")} ج.م · الموعد {upcomingItem.due_date}
                    </p>
                  </div>
                </Link>
              )}

              <div className="p-3.5 rounded-2xl bg-[#0B0B0B] border border-[#242424] flex items-start gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#1D1D1D] text-[#C4FF00] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white">تذكير المهام اليومية</h4>
                  <p className="text-[11px] text-[#9A9A9A] mt-0.5">
                    {pendingTasks.length > 0
                      ? `متبقي لك ${pendingTasks.length} مهام اليوم من خطة أهدافك.`
                      : "أنجزت كل مهامك المجدولة اليوم!"}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={requestBrowserNotifications}
              className="btn-primary-orange w-full py-3 rounded-2xl text-xs flex items-center justify-center gap-2"
            >
              <Bell className="w-4 h-4" />
              <span>
                {browserNotificationsEnabled ? "الإشعارات مفعلة ✅" : "تفعيل إشعارات الموبايل"}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}