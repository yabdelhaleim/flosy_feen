"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { goalApi } from "@/lib/api";
import { ArrowRight, Trophy, Plus, CheckCircle2, Zap } from "lucide-react";

export default function WeeklyReviewPage() {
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
    await goalApi.createReward({
      title: rewardTitle.trim(),
      xp_required: parseInt(xpRequired) || 100,
    });
    setRewardTitle("");
    showToast("تم إضافة المكافأة 🏆");
    loadReview();
  };

  const handleClaim = async (id: number) => {
    const res = await goalApi.claimReward(id);
    showToast(res.message);
    loadReview();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#222] border-t-[#C4FF00] rounded-full animate-spin" />
      </div>
    );
  }

  const review = data?.review || {};
  const stats = data?.stats || { xp: 0, level: 1 };
  const rewards = data?.rewards || [];

  return (
    <div className="min-h-screen bg-[#050505] text-white pb-28 px-4 pt-6 select-none">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-[#C4FF00] text-[#050505] px-4 py-2 rounded-full text-xs font-black">
          {toast}
        </div>
      )}

      <div className="flex items-center gap-3 mb-6">
        <Link
          href="/goals"
          className="w-10 h-10 rounded-xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white"
        >
          <ArrowRight className="w-5 h-5" />
        </Link>
        <div>
          <p className="text-[10px] font-bold text-[#C4FF00] uppercase">WEEKLY AUTO-REVIEW</p>
          <h1 className="text-xl font-black">المراجعة الأسبوعية والمكافآت 🏆</h1>
        </div>
      </div>

      {/* بطاقة ملخص الأسبوع */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-5 mb-6">
        <p className="text-[10px] font-bold text-[#888888] mb-3">{review.period}</p>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-[#050505] border border-[#2A2A2A] rounded-xl p-3">
            <p className="text-2xl font-black text-[#C4FF00]">{review.completion_rate ?? 0}%</p>
            <p className="text-[10px] font-bold text-[#888888] mt-1">نسبة الالتزام</p>
          </div>
          <div className="bg-[#050505] border border-[#2A2A2A] rounded-xl p-3">
            <p className="text-2xl font-black text-white">{review.total_minutes ?? 0}</p>
            <p className="text-[10px] font-bold text-[#888888] mt-1">دقيقة تركيز</p>
          </div>
          <div className="bg-[#050505] border border-[#2A2A2A] rounded-xl p-3">
            <p className="text-2xl font-black text-[#C4FF00]">+{review.xp_earned ?? 0}</p>
            <p className="text-[10px] font-bold text-[#888888] mt-1">XP الأسبوع</p>
          </div>
        </div>
      </div>

      {/* متجر المكافآت الذاتي */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-2xl p-4 mb-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-black flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[#C4FF00]" />
            <span>متجر مكافآتك الذاتي</span>
          </h2>
          <span className="text-xs font-black text-[#C4FF00] flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" /> {stats.xp} XP
          </span>
        </div>

        <form onSubmit={handleAddReward} className="flex gap-2 mb-4">
          <input
            type="text"
            value={rewardTitle}
            onChange={(e) => setRewardTitle(e.target.value)}
            placeholder="مكافأة (مثلاً: خروجة / قهوة)"
            className="flex-1 bg-[#050505] border border-[#2A2A2A] rounded-xl px-3 py-2 text-xs font-bold text-white outline-none focus:border-[#C4FF00]"
          />
          <input
            type="number"
            value={xpRequired}
            onChange={(e) => setXpRequired(e.target.value)}
            className="w-20 bg-[#050505] border border-[#2A2A2A] rounded-xl px-2 py-2 text-xs font-bold text-[#C4FF00] text-center outline-none"
          />
          <button
            type="submit"
            className="bg-[#C4FF00] text-[#050505] px-3 rounded-xl font-black text-xs flex items-center justify-center"
          >
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="space-y-2.5">
          {rewards.length === 0 ? (
            <p className="text-xs text-[#888888] text-center py-4">أضف أول مكافأة تحفزك!</p>
          ) : (
            rewards.map((r: any) => {
              const canClaim = !r.is_claimed && stats.xp >= r.xp_required;
              return (
                <div
                  key={r.id}
                  className="bg-[#050505] border border-[#2A2A2A] rounded-xl p-3 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold text-white">{r.title}</p>
                    <p className="text-[10px] font-bold text-[#C4FF00]">{r.xp_required} XP</p>
                  </div>
                  {r.is_claimed ? (
                    <span className="text-[10px] font-bold text-[#888888] flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C4FF00]" /> تم الاستلام
                    </span>
                  ) : (
                    <button
                      disabled={!canClaim}
                      onClick={() => handleClaim(r.id)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black ${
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