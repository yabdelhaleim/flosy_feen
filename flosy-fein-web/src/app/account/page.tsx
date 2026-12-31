"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authApi, getUser, multiPlatformApi, profileApi, youtubeOAuthApi } from "@/lib/api";
import { formatMoney } from "@/lib/formatters";
import { toLocalDateString } from "@/lib/vanta";
import {
  AppBar,
  Card,
  FormField,
  PrimaryButton,
  SecondaryButton,
  Sheet,
  Toast,
} from "@/components/ui";
import { SalarySheet } from "@/components/vanta/SalarySheet";
import { ChevronLeft } from "lucide-react";

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [salarySheetOpen, setSalarySheetOpen] = useState(false);

  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">("default");
  const [howToOpenNotif, setHowToOpenNotif] = useState(false);

  const [installPrompt, setInstallPrompt] = useState<any>(null);

  const [exporting, setExporting] = useState(false);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const [logoutSheetOpen, setLogoutSheetOpen] = useState(false);
  const [ytStatus, setYtStatus] = useState<any>(null);
  const [ytBusy, setYtBusy] = useState(false);
  const [mpStatus, setMpStatus] = useState<any>(null);
  const [toast, setToast] = useState("");
  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  useEffect(() => {
    const current = getUser();
    if (!current) {
      router.push("/auth/login");
      return;
    }
    setUser(current);
    profileApi.get().then((fresh) => fresh && setUser(fresh)).catch(() => {});
    youtubeOAuthApi.getStatus().then((st) => st && setYtStatus(st)).catch(() => {});
    multiPlatformApi.getStatus().then((st) => st && setMpStatus(st)).catch(() => {});

    if (typeof window !== "undefined") {
      if ("Notification" in window) {
        setNotifPerm(Notification.permission);
      } else {
        setNotifPerm("unsupported");
      }

      const handleBeforeInstall = (e: any) => {
        e.preventDefault();
        setInstallPrompt(e);
      };
      window.addEventListener("beforeinstallprompt", handleBeforeInstall);
      return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    }
  }, [router]);

  const handleRequestNotif = async () => {
    if (!("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === "granted") showToast("تم تفعيل الإشعارات");
  };

  const handleTestNotif = () => {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("VANTA", {
        body: "التنبيه شغال تمام — هنفكرك قبل ميعاد القسط بيوم.",
        icon: "/icons/vanta-192.png",
      });
      showToast("اتبعَت إشعار تجريبي");
    }
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleConnectYouTube = async () => {
    setYtBusy(true);
    try {
      const data = await youtubeOAuthApi.getConnectUrl();
      if (data?.auth_url && typeof window !== "undefined") {
        window.location.href = data.auth_url;
      }
    } catch (err: any) {
      showToast(err?.message || "تعذر بدء ربط Google OAuth");
    } finally {
      setYtBusy(false);
    }
  };

  const handleDisconnectYouTube = async (connId: number) => {
    setYtBusy(true);
    try {
      const res = await youtubeOAuthApi.disconnect(connId);
      showToast(res.message || "تم فصل الربط مع حفظ البيانات");
      const fresh = await youtubeOAuthApi.getStatus();
      setYtStatus(fresh);
    } catch (err: any) {
      showToast(err?.message || "تعذر فصل الربط");
    } finally {
      setYtBusy(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const data = await profileApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `vanta-data-${toLocalDateString()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("اتحمل ملف بياناتك");
    } catch (err: any) {
      showToast(err?.message || "تعذر تصدير البيانات");
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== "احذف") {
      setDeleteError("اكتب كلمة «احذف» للتأكيد");
      return;
    }
    setDeleting(true);
    setDeleteError("");
    try {
      await profileApi.deleteAccount("احذف");
      localStorage.removeItem("flosy_token");
      localStorage.removeItem("flosy_user");
      router.push("/auth/login");
    } catch (err: any) {
      setDeleteError(err?.message || "تعذر حذف الحساب");
    } finally {
      setDeleting(false);
    }
  };

  const handleLogout = async () => {
    await authApi.logout();
    router.push("/auth/login");
  };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar title="حسابي" />
      <Toast message={toast} />

      <div className="p-4 space-y-3">
        {/* 2. الهوية */}
        <Card className="flex items-center gap-3">
          <div className="w-[44px] h-[44px] rounded-[999px] bg-[#1D1D1D] border border-[#2A2A2A] flex items-center justify-center text-[16px] font-bold text-[#C4FF00] shrink-0">
            {user?.name ? user.name[0] : "م"}
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-[#FFFFFF] truncate">{user?.name || "المستخدم"}</p>
            <p className="text-[11px] font-semibold text-[#9A9A9A] truncate" dir="ltr">
              {user?.email || ""}
            </p>
          </div>
        </Card>

        {/* 3. الفلوس */}
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-[#FFFFFF]">الفلوس</h2>
            <button
              type="button"
              onClick={() => setSalarySheetOpen(true)}
              className="text-[13px] font-semibold text-[#C4FF00]"
            >
              تعديل
            </button>
          </div>
          <div className="divide-y divide-[#2A2A2A] text-[14px] font-display tabular-nums">
            <div className="py-2 flex justify-between">
              <span className="text-[#9A9A9A]">المرتب الشهري</span>
              <bdi className="font-semibold text-[#FFFFFF]">
                {Number(user?.salary_amount ?? 0) > 0 ? formatMoney(user.salary_amount, 0) : "لسه متسجلش"}
              </bdi>
            </div>
            <div className="py-2 flex justify-between">
              <span className="text-[#9A9A9A]">يوم القبض</span>
              <bdi className="font-semibold text-[#FFFFFF]">{user?.salary_day || 25}</bdi>
            </div>
          </div>
        </Card>

        {/* 4. الإشعارات (3 حالات فقط من Notification.permission) */}
        <Card className="space-y-3">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">الإشعارات</h2>
          {notifPerm === "default" && (
            <>
              <p className="text-[13px] text-[#9A9A9A]">مش مفعّلة</p>
              <SecondaryButton onClick={handleRequestNotif}>فعّل</SecondaryButton>
            </>
          )}
          {notifPerm === "granted" && (
            <>
              <p className="text-[13px] text-[#00BB7F]">مفعّلة</p>
              <SecondaryButton onClick={handleTestNotif}>ابعت تجربة</SecondaryButton>
            </>
          )}
          {notifPerm === "denied" && (
            <>
              <p className="text-[13px] text-[#9A9A9A]">مقفولة من إعدادات المتصفح</p>
              <SecondaryButton onClick={() => setHowToOpenNotif(true)}>إزاي أفتحها</SecondaryButton>
            </>
          )}
          {notifPerm === "unsupported" && (
            <p className="text-[13px] text-[#9A9A9A]">المتصفح الحالي لا يدعم الإشعارات.</p>
          )}
        </Card>

        {/* 4.5 ربط قناة يوتيوب الرسمية (OAuth 2.0) */}
        <Card className="space-y-3">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">ربط قناة يوتيوب (OAuth)</h2>
          {(() => {
            const activeYt = (ytStatus?.connections || []).find(
              (c: any) => c.auth_mode === "oauth" && c.status === "active"
            );
            if (activeYt) {
              return (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-[#FFFFFF] font-bold">{activeYt.account_name || activeYt.account_handle || activeYt.external_account_id}</span>
                    <span className="text-[#00BB7F] font-semibold">متصل رسمياً ✅</span>
                  </div>
                  <p className="text-[11px] text-[#9A9A9A]">
                    متاح سحب CTR وImpressions ومتوسط وقت المشاهدة (AVD) وتصنيف Shorts بدقة.
                  </p>
                  <SecondaryButton disabled={ytBusy} onClick={() => handleDisconnectYouTube(activeYt.id)}>
                    فصل الربط (مع حفظ التاريخ)
                  </SecondaryButton>
                </div>
              );
            }
            return (
              <div className="space-y-2.5">
                <p className="text-[12px] text-[#9A9A9A]">
                  اربط قناتك بصلاحية قراءة فقط لعرض CTR وImpressions ومدة المشاهدة.
                </p>
                <SecondaryButton disabled={ytBusy} onClick={handleConnectYouTube}>
                  {ytBusy ? "جاري التجهيز..." : "ربط قناة يوتيوب"}
                </SecondaryButton>
              </div>
            );
          })()}
        </Card>

        {/* 4.6 منصات المحتوى الإضافية (Instagram / Facebook / TikTok) */}
        <Card className="space-y-3">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">ربط المنصات الأخرى</h2>
          <div className="divide-y divide-[#2A2A2A] text-[13px]">
            {(["instagram", "facebook", "tiktok"] as const).map((plat) => {
              const enabled = Boolean(mpStatus?.flags?.[plat]);
              const activeConn = (mpStatus?.connections || []).find(
                (c: any) => c.platform === plat && c.status === "active"
              );
              const label = plat === "instagram" ? "إنستجرام" : plat === "facebook" ? "فيسبوك" : "تيك توك";
              return (
                <div key={plat} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[#FFFFFF] font-bold block">{label}</span>
                    <span className="text-[11px] text-[#9A9A9A]">
                      {activeConn
                        ? `متصل (${activeConn.account_name || activeConn.external_account_id})`
                        : enabled
                          ? "جاهز للربط"
                          : "موقوف لحين اعتماد مراجعة المنصة"}
                    </span>
                  </div>
                  {activeConn ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await multiPlatformApi.disconnect(plat, activeConn.id);
                        const fresh = await multiPlatformApi.getStatus();
                        setMpStatus(fresh);
                        showToast(`تم فصل ${label} مع حفظ التاريخ`);
                      }}
                      className="text-[11px] font-bold text-[#FF2357]"
                    >
                      فصل
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!enabled}
                      onClick={async () => {
                        try {
                          const d = await multiPlatformApi.getConnectUrl(plat);
                          if (d?.auth_url && typeof window !== "undefined") {
                            window.location.href = d.auth_url;
                          }
                        } catch (err: any) {
                          showToast(err?.message || "الربط غير متاح حالياً");
                        }
                      }}
                      className={`text-[11px] font-bold ${enabled ? "text-[#C4FF00]" : "text-[#666666]"}`}
                    >
                      {enabled ? "ربط" : "قريباً"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {/* 5. التطبيق */}
        <Card className="space-y-2">
          <h2 className="text-[15px] font-bold text-[#FFFFFF]">التطبيق</h2>
          <div className="divide-y divide-[#2A2A2A] text-[14px]">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="w-full py-2.5 flex items-center justify-between text-right"
              >
                <span className="text-[#FFFFFF]">ثبّت على الشاشة الرئيسية</span>
                <span className="text-[#C4FF00] font-semibold">ثبّت</span>
              </button>
            )}
            <div className="py-2 flex items-center justify-between font-display tabular-nums">
              <span className="text-[#9A9A9A]">الإصدار</span>
              <span className="text-[#FFFFFF]">1.0.0</span>
            </div>
          </div>
        </Card>

        {/* 6. قانوني وبياناتي */}
        <Card className="space-y-1">
          <h2 className="text-[15px] font-bold text-[#FFFFFF] pb-1">قانوني وبياناتي</h2>
          <div className="divide-y divide-[#2A2A2A] text-[14px]">
            <Link href="/terms" className="py-3 flex items-center justify-between text-[#FFFFFF]">
              <span>الشروط والأحكام</span>
              <ChevronLeft className="w-4 h-4 text-[#9A9A9A]" />
            </Link>
            <Link href="/privacy" className="py-3 flex items-center justify-between text-[#FFFFFF]">
              <span>سياسة الخصوصية</span>
              <ChevronLeft className="w-4 h-4 text-[#9A9A9A]" />
            </Link>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="w-full py-3 flex items-center justify-between text-right text-[#FFFFFF]"
            >
              <span>{exporting ? "جاري التجهيز..." : "صدّر بياناتي"}</span>
              <ChevronLeft className="w-4 h-4 text-[#9A9A9A]" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmText("");
                setDeleteError("");
                setDeleteSheetOpen(true);
              }}
              className="w-full py-3 flex items-center justify-between text-right text-[#FF2357]"
            >
              <span>احذف حسابي</span>
              <ChevronLeft className="w-4 h-4 text-[#FF2357]" />
            </button>
          </div>
        </Card>

        {/* 7. تسجيل الخروج */}
        <SecondaryButton onClick={() => setLogoutSheetOpen(true)}>تسجيل الخروج</SecondaryButton>
      </div>

      <SalarySheet
        open={salarySheetOpen}
        onClose={() => setSalarySheetOpen(false)}
        initialSalary={user?.salary_amount}
        initialDay={user?.salary_day}
        onSaved={() => {
          setUser(getUser());
          showToast("تم تحديث المرتب");
        }}
      />

      <Sheet
        open={howToOpenNotif}
        onClose={() => setHowToOpenNotif(false)}
        title="إزاي تفتح الإشعارات من المتصفح"
      >
        <ol className="space-y-2 text-[13px] text-[#9A9A9A] list-decimal pr-5">
          <li>اضغط على علامة القفل أو الإعدادات جنب عنوان الموقع فوق.</li>
          <li>اختار «الإشعارات» أو «الأذونات».</li>
          <li>غيّر الإشعارات لـ «سماح»، وبعدها اعمل تحديث للصفحة.</li>
        </ol>
        <PrimaryButton onClick={() => setHowToOpenNotif(false)}>تمام</PrimaryButton>
      </Sheet>

      <Sheet
        open={deleteSheetOpen}
        onClose={() => setDeleteSheetOpen(false)}
        title="حذف الحساب نهائياً"
      >
        <p className="text-[13px] text-[#9A9A9A]">
          كل مصاريفك وأقساطك وأهدافك هتتمسح نهائياً ومفيش رجوع. اكتب كلمة «احذف» للتأكيد.
        </p>
        <FormField label="التأكيد" error={deleteError}>
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => {
              setDeleteConfirmText(e.target.value);
              setDeleteError("");
            }}
            placeholder="اكتب: احذف"
            className="w-full h-[48px] px-3 bg-transparent text-[14px] text-[#FFFFFF] outline-none"
          />
        </FormField>
        <div className="space-y-2">
          <PrimaryButton
            loading={deleting}
            onClick={handleDeleteAccount}
            className="bg-[#FF2357] text-[#FFFFFF]"
          >
            احذف الحساب نهائياً
          </PrimaryButton>
          <SecondaryButton onClick={() => setDeleteSheetOpen(false)}>إلغاء</SecondaryButton>
        </div>
      </Sheet>

      <Sheet
        open={logoutSheetOpen}
        onClose={() => setLogoutSheetOpen(false)}
        title="تسجيل الخروج"
      >
        <p className="text-[14px] text-[#9A9A9A]">متأكد إنك عايز تخرج من حسابك؟</p>
        <div className="space-y-2">
          <PrimaryButton onClick={handleLogout}>تأكيد الخروج</PrimaryButton>
          <SecondaryButton onClick={() => setLogoutSheetOpen(false)}>إلغاء</SecondaryButton>
        </div>
      </Sheet>
    </div>
  );
}
