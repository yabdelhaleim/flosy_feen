"use client";

import Link from "next/link";
import { AppBar, Card } from "@/components/ui";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar
        title="الشروط والأحكام"
        action={
          <Link href="/account" className="text-[13px] font-semibold text-[#C4FF00]">
            رجوع
          </Link>
        }
      />

      <div className="p-4 space-y-3 text-[13px] leading-[1.7] text-[#9A9A9A]">
        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">١. طبيعة تطبيق VANTA</h2>
          <p>
            VANTA هو مساعد شخصي لتنظيم الميزانية اليومية والمصروفات والأقساط والأهداف. التطبيق أداة مساعدة
            للتخطيط الشخصي ولا يُعد استشارة مالية أو بنكية أو قانونية رسمية.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">٢. دقة الحسابات</h2>
          <p>
            تعتمد أرقام الميزانية اليومية على البيانات التي تسجلها بنفسك (المرتب، يوم القبض، المصاريف،
            والأقساط). أنت مسؤول عن مراجعة هذه المدخلات وتحديثها.
          </p>
        </Card>

        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">٣. الحساب والمسؤولية</h2>
          <p>
            يجب الحفاظ على سرية بيانات الدخول الخاصة بك. يحق لك في أي وقت تصدير جميع بياناتك أو حذف حسابك
            نهائياً من صفحة «حسابي».
          </p>
        </Card>
      </div>
    </div>
  );
}
