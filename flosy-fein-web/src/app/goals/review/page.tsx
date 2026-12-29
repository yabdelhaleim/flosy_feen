"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { goalApi, getUser } from "@/lib/api";
import { ArrowRight, Trophy, Plus, CheckCircle2, Zap, BarChart2 } from "lucide-react";

export default function WeeklyReviewPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [rewardTitle, setRewardTitle] = useState("");
  const [xpRequired, setXpRequired] = useState("100");
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadReview = async () => {
    try {
      if (!getUser()) {
        router.push("/auth/login");
        return;
      }
      const res = await goalApi.getWeeklyReview();
      setData(res);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReview();
  }, []);

  const handleAddReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rewardTitle.trim()) return;
    try {
      await goalApi.createReward({
        title: rewardTitle.trim(),
        xp_required: parseInt(xpRequired) || 100,
      });
      setRewardTitle("");
      showToast("تم إضافة المكافأة 🏆");
      loadReview();
    } catch (err: any) {
      showToast(err?.message || "تعذر إضافة المكافأة");
    }
  };

  const handleClaim = async (id: number) => {
    try {
      const res = await goalApi.claimReward(id);
      showToast(res.message);
      loadReview();
    } catch (err: any) {
      showToast(err?.message || "نقاطك غير كافية حالياً");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#2A2A2A] border-t-[#C4FF00] rounded-full animate-spin" />
      </div>
    );
  }

  const review = data?.review || {};
  const stats = data?.stats || { xp: 0, available_xp: 0, level: 1 };
  const availableXp = stats.available_xp ?? stats.xp ?? 0;
  const rewards = data?.rewards || [];
  const buckets = review?.patterns?.buckets || [];
  const maxBucket = Math.max(1, ...buckets.map((b: any) => b.count || 0));

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-6 select-none space-y-5">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Link
          href="/goals"
          className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
        >
          <ArrowRight className="w-5 h-5" />
        </Link>
        <div>
          <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
            WEEKLY AUTO-REVIEW
          </p>
          <h1 className="text-xl font-black">المراجعة الأسبوعية والمكافآت 🏆</h1>
        </div>
      </div>

      {/* بطاقة ملخص الأسبوع */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-5">
        <p className="text-[10px] font-bold text-[#9A9A9A] mb-3">{review.period}</p>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3">
            <p className="text-2xl font-black text-[#C4FF00] font-display">{review.completion_rate ?? 0}%</p>
            <p className="text-[10px] font-bold text-[#9A9A9A] mt-1">نسبة الالتزام</p>
          </div>
          <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3">
            <p className="text-2xl font-black text-white font-display">{review.total_minutes ?? 0}</p>
            <p className="text-[10px] font-bold text-[#9A9A9A] mt-1">دقيقة تركيز</p>
          </div>
          <div className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3">
            <p className="text-2xl font-black text-[#C4FF00] font-display">+{review.xp_earned ?? 0}</p>
            <p className="text-[10px] font-bold text-[#9A9A9A] mt-1">XP الأسبوع</p>
          </div>
        </div>
      </div>

      {/* توزيع أوقات الإنجاز (كاشف الأنماط) */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-[#C4FF00]" />
          <h2 className="text-sm font-black">تحليل أوقات إنجازك</h2>
        </div>
        <div className="space-y-2.5">
          {buckets.map((b: any, i: number) => {
            const widthPct = Math.round(((b.count || 0) / maxBucket) * 100);
            return (
              <div key={i} className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold">
                  <span className="text-white">{b.label}</span>
                  <span className="text-[#C4FF00] font-display">{b.count} مهمة</span>
                </div>
                <div className="w-full h-2 bg-[#0B0B0B] rounded-full overflow-hidden">
                  <div className="h-full bg-[#C4FF00] rounded-full" style={{ width: `${widthPct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* متجر المكافآت الذاتي */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-black flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#C4FF00]" />
            <span>متجر مكافآتك الذاتي</span>
          </h2>
          <span className="text-xs font-black text-[#C4FF00] flex items-center gap-1 font-display">
            <Zap className="w-3.5 h-3.5" /> متاح: {availableXp} XP
          </span>
        </div>

        <form onSubmit={handleAddReward} className="flex gap-2 mb-4">
          <input
            type="text"
            value={rewardTitle}
            onChange={(e) => setRewardTitle(e.target.value)}
            placeholder="مكافأة (مثلاً: خروجة / قهوة)"
            className="flex-1 bg-[#0B0B0B] border border-[#2E2E2E] rounded-xl px-3 py-2.5 text-xs font-bold text-white outline-none focus:border-[#C4FF00]"
          />
          <input
            type="number"
            min="10"
            value={xpRequired}
            onChange={(e) => setXpRequired(e.target.value)}
            className="w-20 bg-[#0B0B0B] border border-[#2E2E2E] rounded-xl px-2 py-2.5 text-xs font-black text-[#C4FF00] text-center outline-none"
          />
          <button
            type="submit"
            className="bg-[#C4FF00] text-[#050505] px-3.5 rounded-xl font-black text-xs flex items-center justify-center"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
          </button>
        </form>

        <div className="space-y-2.5">
          {rewards.length === 0 ? (
            <p className="text-xs text-[#9A9A9A] text-center py-4">أضف أول مكافأة تحفزك!</p>
          ) : (
            rewards.map((r: any) => {
              const canClaim = !r.is_claimed && availableXp >= r.xp_required;
              return (
                <div
                  key={r.id}
                  className="bg-[#0B0B0B] border border-[#242424] rounded-2xl p-3 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold text-white">{r.title}</p>
                    <p className="text-[10px] font-bold text-[#C4FF00] font-display">{r.xp_required} XP</p>
                  </div>
                  {r.is_claimed ? (
                    <span className="text-[10px] font-bold text-[#9A9A9A] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C4FF00]" /> تم الاستلام
                    </span>
                  ) : (
                    <button
                      disabled={!canClaim}
                      onClick={() => handleClaim(r.id)}
                      className={`px-3.5 py-1.5 rounded-xl text-[11px] font-black ${
                        canClaim
                          ? "bg-[#C4FF00] text-[#050505]"
                          : "bg-[#1A1A1A] text-[#555555] cursor-not-allowed"
                      }`}
                    >
                      استلم
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}