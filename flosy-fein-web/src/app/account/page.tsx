"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authApi, getUser, multiPlatformApi, profileApi, youtubeOAuthApi } from "@/lib/api";
import { formatMoney, formatNumber } from "@/lib/formatters";
import { toLocalDateString } from "@/lib/vanta";
import {
  AppBar,
  Badge,
  Card,
  FormField,
  MetricTile,
  PrimaryButton,
  SecondaryButton,
  SectionHeader,
  Sheet,
  Toast,
} from "@/components/ui";
import { SalarySheet } from "@/components/vanta/SalarySheet";
import {
  BarChart3,
  ChevronLeft,
  Globe,
  KeyRound,
  Link2,
  PlaySquare,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

const PLATFORM_NAMES: Record<string, string> = {
  youtube: "يوتيوب",
  instagram: "إنستجرام",
  facebook: "فيسبوك",
  tiktok: "تيك توك",
};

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

  // ربط المنصات + OAuth
  const [ytStatus, setYtStatus] = useState<any>(null);
  const [ytBusy, setYtBusy] = useState(false);
  const [ytSyncing, setYtSyncing] = useState(false);
  const [mpStatus, setMpStatus] = useState<any>(null);
  const [mpBusyPlat, setMpBusyPlat] = useState<string | null>(null);

  // مفتاح YouTube API الشخصي
  const [apiKeySheetOpen, setApiKeySheetOpen] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [savingApiKey, setSavingApiKey] = useState(false);

  const [toast, setToast] = useState("");
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }, []);

  const refreshConnections = useCallback(async () => {
    const [yt, mp] = await Promise.all([
      youtubeOAuthApi.getStatus().catch(() => null),
      multiPlatformApi.getStatus().catch(() => null),
    ]);
    if (yt) setYtStatus(yt);
    if (mp) setMpStatus(mp);
  }, []);

  useEffect(() => {
    const current = getUser();
    if (!current) {
      router.push("/auth/login");
      return;
    }
    setUser(current);
    profileApi.get().then((fresh) => fresh && setUser(fresh)).catch(() => {});
    refreshConnections();

    if (typeof window !== "undefined") {
      // قراءة نتيجة رجوع OAuth من المتصفح
      const params = new URLSearchParams(window.location.search);
      const oauthResult = params.get("oauth");
      const oauthPlatform = params.get("platform");
      if (oauthResult === "success") {
        const pname = PLATFORM_NAMES[oauthPlatform || ""] || oauthPlatform || "الحساب";
        showToast(`تم ربط ${pname} بنجاح`);
        router.replace("/account", { scroll: false });
      } else if (oauthResult === "error") {
        const pname = PLATFORM_NAMES[oauthPlatform || ""] || oauthPlatform || "الحساب";
        showToast(`تعذر إتمام ربط ${pname} — حاول مجدداً`);
        router.replace("/account", { scroll: false });
      }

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
  }, [router, refreshConnections, showToast]);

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

  const handleSyncYouTube = async (connId: number) => {
    setYtSyncing(true);
    try {
      const res = await youtubeOAuthApi.syncNow(connId);
      showToast(res?.message || "تم تحديث تحليلات يوتيوب بنجاح");
      await refreshConnections();
    } catch (err: any) {
      showToast(err?.message || "تعذر تحديث التحليلات الآن");
    } finally {
      setYtSyncing(false);
    }
  };

  const handleDisconnectYouTube = async (connId: number) => {
    setYtBusy(true);
    try {
      const res = await youtubeOAuthApi.disconnect(connId);
      showToast(res.message || "تم فصل الربط مع حفظ البيانات");
      await refreshConnections();
    } catch (err: any) {
      showToast(err?.message || "تعذر فصل الربط");
    } finally {
      setYtBusy(false);
    }
  };

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingApiKey(true);
    try {
      const updated = await profileApi.update({
        youtube_api_key: apiKeyInput.trim() ? apiKeyInput.trim() : null,
      });
      setUser(updated);
      setApiKeyInput("");
      setApiKeySheetOpen(false);
      showToast("تم حفظ إعداد مفتاح YouTube API");
    } catch (err: any) {
      showToast(err?.message || "تعذر تحديث المفتاح");
    } finally {
      setSavingApiKey(false);
    }
  };

  const handleClearApiKey = async () => {
    setSavingApiKey(true);
    try {
      const updated = await profileApi.update({ youtube_api_key: null });
      setUser(updated);
      setApiKeyInput("");
      setApiKeySheetOpen(false);
      showToast("تم مسح المفتاح الشخصي");
    } catch (err: any) {
      showToast(err?.message || "تعذر مسح المفتاح");
    } finally {
      setSavingApiKey(false);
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

  const activeYt = (ytStatus?.connections || []).find(
    (c: any) => c.auth_mode === "oauth" && c.status === "active"
  );
  const ytSummary = ytStatus?.analytics_summary;

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-24">
      <AppBar title="حسابي" subtitle="البيانات الشخصية · ربط المنصات · الإعدادات" />
      <Toast message={toast} />

      <div className="p-4 space-y-3.5">
        {/* 1. الهوية */}
        <Card className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-[46px] h-[46px] rounded-[999px] bg-[#1D1D1D] border border-[#C4FF00]/40 flex items-center justify-center text-[17px] font-black text-[#C4FF00] shrink-0">
              {user?.name ? user.name[0] : "م"}
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-[#FFFFFF] truncate">{user?.name || "المستخدم"}</p>
              <p className="text-[11px] font-semibold text-[#9A9A9A] truncate" dir="ltr">
                {user?.email || ""}
              </p>
            </div>
          </div>
          {activeYt && <Badge tone="emerald">قناة موثّقة</Badge>}
        </Card>

        {/* 2. الفلوس */}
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

        {/* 3. ربط قناة يوتيوب الرسمية (OAuth 2.0 + Sync Now) */}
        <section className={activeYt ? "vanta-hero-card p-4 space-y-3" : "bg-[#141414] border border-[#2A2A2A] rounded-[12px] p-4 space-y-3"}>
          <SectionHeader
            icon={<PlaySquare className="w-4 h-4" />}
            title="ربط قناة يوتيوب (OAuth)"
            subtitle={
              activeYt
                ? activeYt.account_name || activeYt.account_handle || activeYt.external_account_id
                : "صلاحية قراءة فقط لعرض CTR وImpressions ومدة المشاهدة"
            }
            action={
              activeYt ? (
                <Badge tone="emerald">
                  <ShieldCheck className="w-3 h-3" />
                  <span>متصل</span>
                </Badge>
              ) : (
                <Badge tone="neutral">غير مربوط</Badge>
              )
            }
          />

          {activeYt ? (
            <div className="space-y-3">
              {ytSummary?.videos_count > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  <MetricTile
                    label="الظهور"
                    value={formatNumber(ytSummary.total_impressions || 0)}
                  />
                  <MetricTile
                    label="CTR"
                    value={ytSummary.avg_ctr !== null ? `${ytSummary.avg_ctr}%` : "—"}
                    accent
                  />
                  <MetricTile
                    label="AVD"
                    value={ytSummary.avg_watch_sec !== null ? `${ytSummary.avg_watch_sec}ث` : "—"}
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={ytSyncing}
                  onClick={() => handleSyncYouTube(activeYt.id)}
                  className="min-h-[42px] px-3 rounded-[10px] bg-[#C4FF00] text-[#050505] text-[12px] font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ytSyncing ? "animate-spin" : ""}`} />
                  <span>{ytSyncing ? "جاري السحب..." : "تحديث التحليلات الآن"}</span>
                </button>
                <Link
                  href="/goals/studio?tab=intelligence"
                  className="min-h-[42px] px-3 rounded-[10px] bg-[#161616] border border-[#2E2E2E] hover:border-[#C4FF00]/60 text-[12px] font-bold text-[#FFFFFF] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[#C4FF00]" />
                  <span>افتح ذكاء القناة</span>
                </Link>
              </div>

              <button
                type="button"
                disabled={ytBusy}
                onClick={() => handleDisconnectYouTube(activeYt.id)}
                className="w-full py-2 text-[11px] font-bold text-[#9A9A9A] hover:text-[#FB7185] transition-colors"
              >
                فصل الربط (مع الحفاظ على السجل التاريخي)
              </button>
            </div>
          ) : (
            <PrimaryButton loading={ytBusy} onClick={handleConnectYouTube}>
              <Link2 className="w-4 h-4" />
              <span>ربط قناة يوتيوب الآن</span>
            </PrimaryButton>
          )}
        </section>

        {/* 4. منصات المحتوى الإضافية (Instagram / Facebook / TikTok) */}
        <Card className="space-y-3">
          <SectionHeader
            icon={<Globe className="w-4 h-4" />}
            title="منصات المحتوى الأخرى"
            subtitle="توحيد الأداء عبر Z_bucket دون خلط أرقام المنصات"
          />
          <div className="divide-y divide-[#2A2A2A] text-[13px]">
            {(["instagram", "facebook", "tiktok"] as const).map((plat) => {
              const enabled = Boolean(mpStatus?.flags?.[plat]);
              const activeConn = (mpStatus?.connections || []).find(
                (c: any) => c.platform === plat && c.status === "active"
              );
              const label = PLATFORM_NAMES[plat];
              const busy = mpBusyPlat === plat;

              return (
                <div key={plat} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[#FFFFFF] font-bold">{label}</span>
                      {activeConn ? (
                        <Badge tone="emerald">متصل</Badge>
                      ) : !enabled ? (
                        <Badge tone="neutral">قريباً</Badge>
                      ) : null}
                    </div>
                    <p className="text-[11px] font-semibold text-[#9A9A9A] truncate mt-0.5">
                      {activeConn
                        ? activeConn.account_name || activeConn.external_account_id
                        : enabled
                          ? "جاهز للربط الآن"
                          : "موقوف حالياً حتى تفعيل التطبيق للمنصة"}
                    </p>
                  </div>

                  {activeConn ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setMpBusyPlat(plat);
                          try {
                            const res = await multiPlatformApi.syncNow(plat, activeConn.id);
                            showToast(res?.message || `تم تحديث ${label}`);
                            await refreshConnections();
                          } catch (err: any) {
                            showToast(err?.message || `تعذر تحديث ${label}`);
                          } finally {
                            setMpBusyPlat(null);
                          }
                        }}
                        className="h-[32px] px-2.5 rounded-[8px] bg-[#1D1D1D] border border-[#2E2E2E] text-[11px] font-bold text-[#C4FF00] flex items-center gap-1"
                      >
                        <RefreshCw className={`w-3 h-3 ${busy ? "animate-spin" : ""}`} />
                        <span>تحديث</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setMpBusyPlat(plat);
                          try {
                            await multiPlatformApi.disconnect(plat, activeConn.id);
                            await refreshConnections();
                            showToast(`تم فصل ${label} مع حفظ التاريخ`);
                          } finally {
                            setMpBusyPlat(null);
                          }
                        }}
                        className="h-[32px] px-2.5 rounded-[8px] border border-[#FF2357]/30 text-[11px] font-bold text-[#FB7185]"
                      >
                        فصل
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={!enabled || busy}
                      onClick={async () => {
                        setMpBusyPlat(plat);
                        try {
                          const d = await multiPlatformApi.getConnectUrl(plat);
                          if (d?.auth_url && typeof window !== "undefined") {
                            window.location.href = d.auth_url;
                          }
                        } catch (err: any) {
                          showToast(err?.message || "الربط غير متاح حالياً");
                        } finally {
                          setMpBusyPlat(null);
                        }
                      }}
                      className={`min-h-[34px] px-3 rounded-[9px] text-[12px] font-bold shrink-0 ${
                        enabled
                          ? "bg-[#C4FF00] text-[#050505]"
                          : "bg-[#1A1A1A] text-[#666666] cursor-not-allowed"
                      }`}
                    >
                      {enabled ? "ربط" : "معطّل"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        {/* 5. مفتاح YouTube API الشخصي (اختياري لحصة أعلى في البحث) */}
        <Card className="space-y-2.5">
          <SectionHeader
            icon={<KeyRound className="w-4 h-4" />}
            title="مفتاح YouTube API الشخصي"
            subtitle="اختياري — يعطيك حصة يومية مستقلة لبحث الترند وفحص القنوات"
            action={
              <Badge tone={user?.has_youtube_key ? "emerald" : "neutral"}>
                {user?.has_youtube_key ? "مفعّل" : "المفتاح العام"}
              </Badge>
            }
          />
          <SecondaryButton onClick={() => setApiKeySheetOpen(true)}>
            {user?.has_youtube_key ? "تغيير أو حذف المفتاح" : "إضافة مفتاح شخصي (اختياري)"}
          </SecondaryButton>
        </Card>

        {/* 6. الإشعارات */}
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

        {/* 7. التطبيق */}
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
              <span className="text-[#FFFFFF]">1.2.0</span>
            </div>
          </div>
        </Card>

        {/* 8. قانوني وبياناتي */}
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

        {/* 9. تسجيل الخروج */}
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
        open={apiKeySheetOpen}
        onClose={() => setApiKeySheetOpen(false)}
        title="مفتاح YouTube API الشخصي"
      >
        <p className="text-[12px] text-[#9A9A9A] leading-relaxed">
          المفتاح يتخزّن مشفّراً بالكامل في حسابك ويُستخدم فقط لطلباتك البحثية لحمايتك من نفاد الحصة العامة.
        </p>
        <form onSubmit={handleSaveApiKey} className="space-y-3">
          <FormField label="أدخل المفتاح الجديد (AIza...)">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              dir="ltr"
              className="w-full h-[46px] px-3 bg-transparent text-[13px] text-[#FFFFFF] outline-none"
            />
          </FormField>
          <PrimaryButton type="submit" loading={savingApiKey} disabled={!apiKeyInput.trim()}>
            حفظ المفتاح المشفّر
          </PrimaryButton>
          {user?.has_youtube_key && (
            <SecondaryButton disabled={savingApiKey} onClick={handleClearApiKey}>
              حذف المفتاح والعودة للنظام العام
            </SecondaryButton>
          )}
        </form>
      </Sheet>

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
