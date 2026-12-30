"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/api";
import { Eye, EyeOff, Mail, Lock, ArrowLeft } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await authApi.login({ email, password });
      router.push("/");
    } catch (err: any) {
      setError(err?.message || "بيانات الدخول غير صحيحة");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#050505] text-white flex flex-col justify-center px-5 py-8 overflow-hidden select-none">
      {/* خطوط نيون مائلة مطابقة للهوية المرجعية */}
      <div className="pointer-events-none absolute top-14 -left-16 w-56 h-[1.5px] bg-[#C4FF00]/60 rotate-[26deg]" />
      <div className="pointer-events-none absolute bottom-20 -right-16 w-56 h-[1.5px] bg-[#C4FF00]/45 rotate-[26deg]" />

      <div className="relative z-10 max-w-sm mx-auto w-full space-y-6">
        {/* الهيدر واللوجو */}
        <div className="text-center space-y-3">
          <div className="inline-block p-1.5 rounded-3xl bg-[#141414] border border-[#C4FF00]/45 shadow-[0_0_30px_rgba(196,255,0,0.22)]">
            <Image
              src="/vanta-logo.jpg"
              alt="VANTA"
              width={112}
              height={112}
              className="w-24 h-24 rounded-2xl object-cover"
              priority
            />
          </div>

          <div>
            <p className="text-[10px] font-bold tracking-[0.25em] text-[#C4FF00] uppercase">
              VANTA · BETTER THAN YESTERDAY
            </p>
            <h1 className="text-3xl font-black tracking-tight text-white mt-1">
              تحكم في <span className="text-[#C4FF00]">فلوسك وأهدافك.</span>
            </h1>
            <p className="text-xs font-semibold text-[#9A9A9A] mt-1">
              سجل دخولك لمتابعة مصاريفك، أقساطك، وخطة أهدافك اليومية
            </p>
          </div>
        </div>

        {/* كارت تسجيل الدخول الواضح */}
        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-5 shadow-2xl space-y-4">
          {error && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold rounded-2xl text-center">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
                البريد الإلكتروني
              </label>
              <div className="relative">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full bg-[#0B0B0B] border border-[#2E2E2E] focus:border-[#C4FF00] rounded-2xl px-4 py-3.5 pl-11 text-sm text-white placeholder:text-[#666666] font-bold outline-none transition-all text-right"
                  dir="rtl"
                />
                <Mail className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#9A9A9A] mb-1.5">
                كلمة المرور
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#0B0B0B] border border-[#2E2E2E] focus:border-[#C4FF00] rounded-2xl px-4 py-3.5 pl-11 pr-11 text-sm text-white placeholder:text-[#666666] font-bold outline-none transition-all text-right"
                  dir="rtl"
                />
                <Lock className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-[#777777] hover:text-white"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#C4FF00] hover:bg-[#D4FF33] active:scale-[0.98] transition-all text-[#050505] font-black text-base rounded-2xl py-3.5 flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(196,255,0,0.3)] mt-2"
            >
              <span>{loading ? "جاري الدخول..." : "دخول الآن"}</span>
              {!loading && <ArrowLeft className="w-4 h-4 stroke-[3]" />}
            </button>
          </form>
        </div>

        {/* رابط إنشاء حساب */}
        <p className="text-center text-xs font-bold text-[#9A9A9A]">
          معندكش حساب لسه؟{" "}
          <Link href="/auth/register" className="text-[#C4FF00] hover:underline font-black">
            اعمل حساب جديد في ثواني
          </Link>
        </p>
      </div>
    </div>
  );
}