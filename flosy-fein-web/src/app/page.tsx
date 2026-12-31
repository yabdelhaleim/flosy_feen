"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  copilotApi,
  getUser,
  multiPlatformApi,
  studioApi,
  summaryApi,
  youtubeOAuthApi,
} from "@/lib/api";
import { formatWeekdayDate } from "@/lib/formatters";
import { ErrorState, Skeleton, Toast } from "@/components/ui";
import { TodayTasksCard } from "@/components/vanta/TodayTasksCard";
import { CreatorNextStepCard } from "@/components/vanta/today/CreatorNextStepCard";
import { CreatorChecklist } from "@/components/vanta/today/CreatorChecklist";
import { ActivePipelineCard } from "@/components/vanta/today/ActivePipelineCard";
import { ChannelSnapshotCard } from "@/components/vanta/today/ChannelSnapshotCard";
import { UpcomingRemindersStrip } from "@/components/vanta/UpcomingRemindersStrip";

const PLATFORM_NAMES_AR: Record<string, string> = {
  youtube: "يوتيوب",
  facebook: "فيسبوك",
  instagram: "إنستجرام",
  tiktok: "تيك توك",
};

/**
 * شاشة "النهاردة" — 100% لصانع المحتوى:
 * 1. أهم خطوة لقناتك النهاردة (الزر الرئيسي الواحد)
 * 2. قائمة بداية حية من 3 خطوات للمستخدم الجديد (تختفي تلقائياً لما تخلص)
 * 3. مهام النهاردة مع زر "ابدأ" يفتح الأداة بتاعتها
 * 4. خط إنتاج فيديوهاتك (أفكار ← بتجهّز ← منشورة)
 * 5. ملخص أداء قنواتك (يوتيوب + فيسبوك + إنستجرام)
 */
export default function TodayPage() {
  const router = useRouter();
  const [userName, setUserName] = useState("");
  const [summary, setSummary] = useState<any>(null);
  const [ytStatus, setYtStatus] = useState<any>(null);
  const [mpStatus, setMpStatus] = useState<any>(null);
  const [coachData, setCoachData] = useState<any>(null);
  const [pendingMatches, setPendingMatches] = useState(0);
  const [pipelineCounts, setPipelineCounts] = useState({ saved: 0, inProgress: 0, published: 0 });
  const [titleChecked, setTitleChecked] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadToday = useCallback(
    async (isInitial = false) => {
      const current = getUser();
      if (!current) {
        router.push("/auth/login");
        return;
      }
      setUserName(current.name || "");
      if (isInitial) setLoading(true);
      else setRefreshing(true);
      setError(false);

      try {
        const [sumRes, ytRes, mpRes, campaigns, feedback, savedRecs, goalRecs, pubRecs] =
          await Promise.all([
            summaryApi.get(),
            youtubeOAuthApi.getStatus().catch(() => null),
            multiPlatformApi.getStatus().catch(() => null),
            copilotApi.getCampaigns().catch(() => []),
            studioApi.getFeedbackSummary().catch(() => null),
            studioApi.getRecommendations("saved").catch(() => []),
            studioApi.getRecommendations("goal_created").catch(() => []),
            studioApi.getRecommendations("published").catch(() => []),
          ]);

        setSummary(sumRes);
        setYtStatus(ytRes);
        setMpStatus(mpRes);
        setPendingMatches(feedback?.pending_confirmations?.length || 0);
        setPipelineCounts({
          saved: (savedRecs || []).length,
          inProgress: (goalRecs || []).length,
          published: (pubRecs || []).length,
        });

        const contentCamp = (campaigns || []).find((c: any) => c.campaign?.domain === "content");
        if (contentCamp?.campaign?.id) {
          const detail = await copilotApi.getCampaignDetail(contentCamp.campaign.id).catch(() => null);
          setCoachData(detail?.coach || null);
        } else {
          setCoachData(null);
        }
      } catch (e) {
        console.error(e);
        setError(true);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    loadToday(true);
    if (typeof window !== "undefined") {
      setTitleChecked(localStorage.getItem("vanta_checked_title") === "1");
    }
  }, [loadToday]);

  const ytConn = (ytStatus?.connections || []).find(
    (c: any) => c.auth_mode === "oauth" && c.status === "active"
  );
  const mpFlags = mpStatus?.flags || {};
  const activeMpConns = (mpStatus?.connections || []).filter(
    (c: any) => c.status === "active" && mpFlags[c.platform] !== false
  );

  const activePlatformNames: string[] = [
    ...(ytConn ? [PLATFORM_NAMES_AR.youtube] : []),
    ...activeMpConns.map((c: any) => PLATFORM_NAMES_AR[c.platform] || c.platform),
  ];
  const connectedCount = activePlatformNames.length;

  const mpSummaries = mpStatus?.platform_summaries || {};
  const totalPosts =
    (ytStatus?.content_summary?.items_count || 0) +
    activeMpConns.reduce(
      (sum: number, c: any) => sum + (mpSummaries[c.platform]?.items_count || 0),
      0
    );
  const totalViews =
    (ytStatus?.content_summary?.total_views || 0) +
    activeMpConns.reduce(
      (sum: number, c: any) => sum + (mpSummaries[c.platform]?.total_views || 0),
      0
    );

  const hasIdea =
    pipelineCounts.saved > 0 ||
    pipelineCounts.inProgress > 0 ||
    pipelineCounts.published > 0 ||
    Boolean(summary?.active_goal);

  const userInitial = userName.trim() ? userName.trim()[0] : "V";

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-[112px]">
      {refreshing && <div className="fixed top-0 left-0 right-0 h-[2px] bg-[#C4FF00] z-50" />}
      <Toast message={toast} />

      <header className="px-5 pt-4 pb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-medium text-[#9A9A9A] truncate">
            {formatWeekdayDate(new Date())}
          </p>
          <h1 className="text-[24px] font-bold leading-[1.2] tracking-[-0.02em] text-[#FFFFFF]">
            النهاردة
          </h1>
          <p className="text-[12px] text-[#9A9A9A] mt-0.5 truncate">
            خطوتك الواحدة لتكبير قناتك اليوم
          </p>
        </div>

        <Link
          href="/account"
          aria-label="حسابي"
          className="w-[44px] h-[44px] rounded-full bg-[#141414] text-[#FFFFFF] text-[15px] font-bold flex items-center justify-center shrink-0 hover:bg-[#1D1D1D] transition-colors"
        >
          {userInitial}
        </Link>
      </header>

      <div className="px-4 pt-1.5 space-y-3">
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-[154px] rounded-[22px]" />
            <Skeleton className="h-[148px] rounded-[22px]" />
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-[126px] rounded-[22px]" />
              <Skeleton className="h-[126px] rounded-[22px]" />
            </div>
          </div>
        ) : error || !summary ? (
          <ErrorState
            message="ما قدرناش نحمّل صفحة النهاردة — تأكد من النت وحاول تاني"
            onRetry={() => loadToday(true)}
          />
        ) : (
          <>
            {/* 1. أهم خطوة لقناتك النهاردة */}
            <CreatorNextStepCard
              connectedCount={connectedCount}
              coachHeadline={coachData?.headline}
              coachActionTitle={coachData?.daily_action?.title}
              coachPriorityFocus={coachData?.priority_focus}
              pendingMatchesCount={pendingMatches}
            />

            {/* 1.5. تنبيه أي فيديو مجدول النهاردة أو فات ميعاده */}
            <UpcomingRemindersStrip onlyUrgent maxItems={2} />

            {/* 2. قائمة بداية حية من 3 خطوات (تختفي تلقائياً بعد إتمامها) */}
            <CreatorChecklist
              connectedDone={connectedCount > 0}
              ideaDone={hasIdea}
              titleCheckedDone={titleChecked}
            />

            {/* 3. مهمة النهاردة مع زر "ابدأ" للأداة المرتبطة */}
            <TodayTasksCard
              todayTasks={summary.today_tasks || { completed: 0, total: 0, items: [] }}
              hasActiveGoal={Boolean(summary.active_goal)}
              activeDomain={summary.active_goal?.domain}
              onUpdated={() => loadToday(false)}
              onToast={showToast}
            />

            {/* 4. خط إنتاج فيديوهاتك */}
            <ActivePipelineCard
              savedCount={pipelineCounts.saved}
              inProgressCount={pipelineCounts.inProgress}
              publishedCount={pipelineCounts.published}
            />

            {/* 5. ملخص أداء قنواتك (كارتين Bento صغيرين بموجات متحركة) */}
            <ChannelSnapshotCard
              connectedCount={connectedCount}
              totalViews={totalViews}
              totalPosts={totalPosts}
              activePlatformNames={activePlatformNames}
            />
          </>
        )}
      </div>
    </div>
  );
}
