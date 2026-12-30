"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getUser, profileApi, authApi } from "@/lib/api";
import {
  User,
  Wallet,
  Calendar,
  LogOut,
  Download,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Lock,
} from "lucide-react";
import Link from "next/link";

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [name, setName] = useState("");
  const [salary, setSalary] = useState("");
  const [salaryDay, setSalaryDay] = useState("25");
  const [youtubeApiKey, setYoutubeApiKey] = useState("");
  const [hasYoutubeKey, setHasYoutubeKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const currentUser = getUser();
    if (!currentUser) {
      router.push("/auth/login");
      return;
    }
    setUser(currentUser);
    setName(currentUser.name || "");
    setSalary(currentUser.salary_amount ? currentUser.salary_amount.toString() : "");
    setSalaryDay(currentUser.salary_day ? currentUser.salary_day.toString() : "25");
    setHasYoutubeKey(Boolean(currentUser.has_youtube_key));

    profileApi.get().then((fresh) => {
      if (fresh) {
        setUser(fresh);
        setHasYoutubeKey(Boolean(fresh.has_youtube_key));
      }
    }).catch(() => {});
  }, []);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setErrorMsg("");

    try {
      const payload: any = {
        name,
        salary_amount: parseFloat(salary) || 0,
        salary_day: parseInt(salaryDay) || 25,
      };
      if (youtubeApiKey.trim() !== "") {
        payload.youtube_api_key = youtubeApiKey.trim();
      }
      const updated = await profileApi.update(payload);
      setUser(updated);
      setHasYoutubeKey(Boolean(updated?.has_youtube_key));
      setYoutubeApiKey("");
      setMessage("تم تحديث بياناتك بنجاح ومزامنة الميزانية! 🎉");
      setTimeout(() => setMessage(""), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "حدث خطأ أثناء التحديث");
    } finally {
      setSaving(false);
    }
  };

  const handleClearYoutubeKey = async () => {
    setSaving(true);
    try {
      const updated = await profileApi.update({ youtube_api_key: "" });
      setUser(updated);
      setHasYoutubeKey(false);
      setYoutubeApiKey("");
      setMessage("تم حذف مفتاح YouTube الشخصي بنجاح");
      setTimeout(() => setMessage(""), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || "تعذر حذف المفتاح");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    if (confirm("هل أنت متأكد من تسجيل الخروج؟")) {
      await authApi.logout();
      router.push("/auth/login");
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-[#050505] text-white min-h-screen pb-28 px-4 pt-5 space-y-4 select-none">
      {/* الهيدر */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="w-10 h-10 rounded-2xl bg-[#141414] border border-[#2A2A2A] flex items-center justify-center text-white hover:border-[#C4FF00]"
          >
            <ArrowRight className="w-5 h-5" />
          </Link>
          <div>
            <p className="text-[10px] font-bold tracking-[0.2em] text-[#C4FF00] uppercase">
              PROFILE & BUDGET
            </p>
            <h1 className="text-xl font-black text-white">حسابي والميزانية</h1>
          </div>
        </div>
      </div>

      {/* كارت الحساب */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-5 text-center space-y-2">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[#C4FF00] text-[#050505] flex items-center justify-center text-2xl font-black shadow-lg">
          {user?.name ? user.name[0] : "م"}
        </div>
        <h2 className="text-lg font-black text-white">{user?.name || "صاحب الحساب"}</h2>
        <p className="text-xs text-[#9A9A9A] font-semibold">{user?.email}</p>
      </div>

      {message && (
        <div className="p-3.5 bg-[#C4FF00]/15 border border-[#C4FF00]/40 text-[#C4FF00] text-xs font-bold rounded-2xl flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold rounded-2xl flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* إعدادات المرتب */}
      <form onSubmit={handleUpdate} className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#242424] pb-3">
          <Wallet className="w-4 h-4 text-[#C4FF00]" />
          <h3 className="text-sm font-black text-white">إعدادات القبض والميزانية</h3>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">الاسم</label>
          <div className="relative">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="clean-input w-full px-4 py-3 text-sm font-bold text-white"
            />
            <User className="w-4 h-4 text-[#9A9A9A] absolute left-3.5 top-3.5" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
            المرتب الشهري (ج.م)
          </label>
          <input
            type="number"
            step="0.01"
            required
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
            className="clean-input w-full px-4 py-3 text-base font-black text-[#C4FF00]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
            يوم القبض في الشهر
          </label>
          <div className="relative">
            <input
              type="number"
              min="1"
              max="31"
              required
              value={salaryDay}
              onChange={(e) => setSalaryDay(e.target.value)}
              className="clean-input w-full px-4 py-3 text-sm font-bold text-white"
            />
            <Calendar className="w-4 h-4 text-[#9A9A9A] absolute left-3.5 top-3.5" />
          </div>
        </div>

        {/* مفتاح YouTube API الاختياري (مشفر) */}
        <div className="pt-2 border-t border-[#242424] space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#9A9A9A] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#C4FF00]" />
              <span>مفتاح YouTube API الشخصي (اختياري)</span>
            </label>
            {hasYoutubeKey && (
              <span className="text-[10px] font-black bg-[#C4FF00]/15 text-[#C4FF00] border border-[#C4FF00]/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" /> مفعل ومشفر
              </span>
            )}
          </div>
          <input
            type="password"
            value={youtubeApiKey}
            onChange={(e) => setYoutubeApiKey(e.target.value)}
            placeholder={
              hasYoutubeKey
                ? "مفتاحك محفوظ ومشفر — اكتب مفتاح جديد لاستبداله"
                : "اختياري: AIza... (يشتغل بدونه عبر المصادر المجانية)"
            }
            className="clean-input w-full px-4 py-2.5 text-xs font-bold text-white"
            dir="ltr"
          />
          {hasYoutubeKey && (
            <button
              type="button"
              onClick={handleClearYoutubeKey}
              className="text-[11px] font-bold text-rose-400 hover:underline"
            >
              إزالة المفتاح الشخصي
            </button>
          )}
        </div>

        <button type="submit" disabled={saving} className="btn-primary-orange w-full py-3.5 text-sm">
          {saving ? "جاري الحفظ..." : "حفظ التعديلات"}
        </button>
      </form>

      {/* PWA & Onboarding */}
      <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <Download className="w-4 h-4 text-[#C4FF00]" />
          <h4 className="text-xs font-black text-white">تثبيت التطبيق على الموبايل (PWA)</h4>
        </div>
        <p className="text-[11px] text-[#9A9A9A] leading-relaxed">
          اضغط قائمة المتصفح واختر <strong className="text-white">«إضافة إلى الشاشة الرئيسية»</strong> لاستخدامه كتطبيق مستقل.
        </p>

        <button
          onClick={() => {
            if (typeof window !== "undefined" && (window as any).showFlosyOnboarding) {
              (window as any).showFlosyOnboarding();
            }
          }}
          className="w-full bg-[#1D1D1D] border border-[#2E2E2E] hover:border-[#C4FF00] text-[#C4FF00] py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>عرض جولة التعريف والإعلانات الترحيبية</span>
        </button>
      </div>

      <button
        onClick={handleLogout}
        className="w-full bg-[#141414] border border-rose-500/30 hover:bg-rose-500/10 text-rose-400 py-3.5 rounded-2xl text-xs font-black flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        <span>تسجيل الخروج</span>
      </button>
    </div>
  );
}