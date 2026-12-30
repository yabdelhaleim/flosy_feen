"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { authApi } from "@/lib/api";
import { Eye, EyeOff, Mail, Lock, User, ArrowLeft } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password !== passwordConfirmation) {
      setError("كلمتا المرور غير متطابقتين");
      return;
    }
    setLoading(true);
    try {
      await authApi.register({
        name,
        email,
        password,
        password_confirmation: passwordConfirmation,
      });
      router.push("/");
    } catch (err: any) {
      setError(err?.message || "حدث خطأ أثناء إنشاء الحساب");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full bg-[#050505] text-white flex flex-col justify-center px-5 py-8 overflow-hidden select-none">
      {/* خطوط نيون مائلة */}
      <div className="pointer-events-none absolute top-14 -left-16 w-56 h-[1.5px] bg-[#C4FF00]/60 rotate-[26deg]" />
      <div className="pointer-events-none absolute bottom-20 -right-16 w-56 h-[1.5px] bg-[#C4FF00]/45 rotate-[26deg]" />

      <div className="relative z-10 max-w-sm mx-auto w-full space-y-5">
        <div className="text-center space-y-2.5">
          <div className="inline-block p-1.5 rounded-3xl bg-[#141414] border border-[#C4FF00]/45 shadow-[0_0_30px_rgba(196,255,0,0.22)]">
            <Image
              src="/vanta-logo.jpg"
              alt="VANTA"
              width={96}
              height={96}
              className="w-20 h-20 rounded-2xl object-cover"
              priority
            />
          </div>

          <div>
            <p className="text-[10px] font-bold tracking-[0.25em] text-[#C4FF00] uppercase">
              VANTA · START YOUR JOURNEY
            </p>
            <h1 className="text-2xl font-black tracking-tight text-white mt-1">
              حساب جديد، <span className="text-[#C4FF00]">انطلاقة جديدة.</span>
            </h1>
          </div>
        </div>

        <div className="bg-[#141414] border border-[#2A2A2A] rounded-3xl p-5 shadow-2xl space-y-3.5">
          {error && (
            <div className="p-3 bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-bold rounded-2xl text-center">
              {error}
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-3">
            <div className="relative">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="الاسم الكامل"
                className="w-full bg-[#0B0B0B] border border-[#2E2E2E] focus:border-[#C4FF00] rounded-2xl px-4 py-3.5 pl-11 text-sm text-white placeholder:text-[#666666] font-bold outline-none transition-all text-right"
                dir="rtl"
              />
              <User className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
            </div>

            <div className="relative">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="البريد الإلكتروني"
                className="w-full bg-[#0B0B0B] border border-[#2E2E2E] focus:border-[#C4FF00] rounded-2xl px-4 py-3.5 pl-11 text-sm text-white placeholder:text-[#666666] font-bold outline-none transition-all text-right"
                dir="rtl"
              />
              <Mail className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
            </div>

            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور (8 أحرف على الأقل)"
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

            <div className="relative">
              <input
                type={showConfirm ? "text" : "password"}
                required
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                placeholder="تأكيد كلمة المرور"
                className="w-full bg-[#0B0B0B] border border-[#2E2E2E] focus:border-[#C4FF00] rounded-2xl px-4 py-3.5 pl-11 pr-11 text-sm text-white placeholder:text-[#666666] font-bold outline-none transition-all text-right"
                dir="rtl"
              />
              <Lock className="w-4 h-4 text-[#C4FF00] absolute left-4 top-1/2 -translate-y-1/2" />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#777777] hover:text-white"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#C4FF00] hover:bg-[#D4FF33] active:scale-[0.98] transition-all text-[#050505] font-black text-base rounded-2xl py-3.5 flex items-center justify-center gap-2 shadow-[0_6px_22px_rgba(196,255,0,0.3)] mt-1"
            >
              <span>{loading ? "جاري الإنشاء..." : "إنشاء الحساب والبدء"}</span>
              {!loading && <ArrowLeft className="w-4 h-4 stroke-[3]" />}
            </button>
          </form>
        </div>

        <p className="text-center text-xs font-bold text-[#9A9A9A]">
          عندك حساب بالفعل؟{" "}
          <Link href="/auth/login" className="text-[#C4FF00] hover:underline font-black">
            سجل دخولك
          </Link>
        </p>
      </div>
    </div>
  );
}