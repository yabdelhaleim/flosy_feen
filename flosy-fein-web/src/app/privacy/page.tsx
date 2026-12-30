"use client";

import Link from "next/link";
import { AppBar, Card } from "@/components/ui";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar
        title="سياسة الخصوصية"
        action={
          <Link href="/account" className="text-[13px] font-semibold text-[#C4FF00]">
            رجوع
          </Link>
        }
      />

      <div className="p-4 space-y-3 text-[13px] leading-[1.7] text-[#9A9A9A]">
        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">١. البيانات التي نجمعها</h2>
          <p>
            نحفظ فقط البيانات اللازمة لتشغيل حسابك: الاسم، البريد الإلكتروني، المرتب ويوم القبض، المصروفات،
            الأقساط، والأهداف والمهام التي تنشئها.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">٢. أين تُحفظ بياناتك ومن يراها</h2>
          <p>
            تُخزّن بياناتك على خوادم VANTA المؤمنة بتشفير الاتصال (HTTPS) ومصادقة Sanctum، ولا يتم بيعها أو
            مشاركتها مع أي طرف ثالث أو شبكات إعلانات.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">٣. حقوقك الكاملة</h2>
          <p>
            يمكنك في أي وقت تنزيل نسخة JSON كاملة من بياناتك عبر زر «صدّر بياناتي»، أو حذف حسابك وكل سجلاتك
            من قاعدة البيانات نهائياً عبر زر «احذف حسابي» في صفحة حسابي.
          </p>
        </Card>
      </div>
    </div>
  );
}
