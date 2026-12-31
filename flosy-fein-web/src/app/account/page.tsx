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
  FormField,
  PrimaryButton,
  SecondaryButton,
  Sheet,
  Toast,
} from "@/components/ui";
import { WaveDivider } from "@/components/vanta/WaveDivider";
import { SalarySheet } from "@/components/vanta/SalarySheet";
import {
  LEAD_OPTIONS,
  dispatchBrowserNotification,
  loadReminderSettings,
  saveReminderSettings,
  type LeadMinutes,
  type ReminderSettings,
  DEFAULT_REMINDER_SETTINGS,
} from "@/lib/reminders";
import {
  BarChart3,
  BellRing,
  ChevronLeft,
  Globe,
  KeyRound,
  Link2,
  PlaySquare,
  RefreshCw,
  Wallet,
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
  const [remSettings, setRemSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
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
  const [ytSyncing, setYtSyncing] = useState(false);
  const [mpStatus, setMpStatus] = useState<any>(null);
  const [mpBusyPlat, setMpBusyPlat] = useState<string | null>(null);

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
      const params = new URLSearchParams(window.location.search);
      const oauthResult = params.get("oauth");
      const oauthPlatform = params.get("platform");
      if (oauthResult === "success") {
        const pname = PLATFORM_NAMES[oauthPlatform || ""] || oauthPlatform || "الحساب";
        showToast(`تم ربط ${pname} بنجاح`);
        router.replace("/account", { scroll: false });
      } else if (oauthResult === "error") {
        const pname = PLATFORM_NAMES[oauthPlatform || ""] || oauthPlatform || "الحساب";
        const reason = params.get("reason");
        showToast(reason || `تعذر إتمام ربط ${pname} — جرّب تاني`);
        router.replace("/account", { scroll: false });
      }

      if ("Notification" in window) setNotifPerm(Notification.permission);
      else setNotifPerm("unsupported");
      setRemSettings(loadReminderSettings());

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
    if (perm === "granted") showToast("تم تفعيل التنبيهات");
  };

  const handleTestNotif = async () => {
    const sent = await dispatchBrowserNotification({
      title: "VANTA — تذكير قناتك",
      body: "التنبيه شغّال تمام — هنفكّرك قبل ميعاد تصوير ونشر أي فيديو في خطتك.",
      url: "/videos",
      tag: "vanta-test-notif",
    });
    if (sent) showToast("بعتنا تنبيه تجريبي");
    else showToast("فعّل إذن الإشعارات الأول");
  };

  const updateRemSetting = (patch: Partial<ReminderSettings>) => {
    setRemSettings(saveReminderSettings(patch));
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
      showToast(err?.message || "تعذر بدء ربط يوتيوب");
    } finally {
      setYtBusy(false);
    }
  };

  const handleSyncYouTube = async (connId: number) => {
    setYtSyncing(true);
    try {
      const res = await youtubeOAuthApi.syncNow(connId);
      showToast(res?.message || "تم تحديث أرقام يوتيوب");
      await refreshConnections();
    } catch (err: any) {
      showToast(err?.message || "تعذر التحديث دلوقتي");
    } finally {
      setYtSyncing(false);
    }
  };

  const handleDisconnectYouTube = async (connId: number) => {
    setYtBusy(true);
    try {
      await youtubeOAuthApi.disconnect(connId);
      showToast("تم فصل القناة مع حفظ السجل السابق");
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
      showToast("تم حفظ مفتاح يوتيوب بنجاح");
    } catch (err: any) {
      showToast(err?.message || "تعذر حفظ المفتاح");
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

  // عرض المنصات المفعّلة أو المربوطة فقط — ممنوع إظهار منصات معطلة أو "قريباً"
  const visibleSocials = (["instagram", "facebook", "tiktok"] as const).filter(
    (plat) =>
      Boolean(mpStatus?.flags?.[plat]) ||
      (mpStatus?.connections || []).some((c: any) => c.platform === plat && c.status === "active")
  );

  return (
    <div className="min-h-screen bg-[#050505] text-[#FFFFFF] pb-28">
      <AppBar title="حسابي" subtitle="بياناتك، ربط قنواتك، والإعدادات" />
      <Toast message={toast} />

      <div className="px-4 pt-3 space-y-3.5">
        {/* 1. بطاقة الهوية */}
        <section className="vanta-tonal-card px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-[46px] h-[46px] rounded-full bg-[#C4FF00] text-[#050505] flex items-center justify-center text-[18px] font-bold shrink-0">
              {user?.name ? user.name[0] : "V"}
            </div>
            <div className="min-w-0">
              <p className="text-[16px] font-bold text-[#FFFFFF] truncate">{user?.name || "المستخدم"}</p>
              <p className="text-[12px] text-[#9A9A9A] truncate" dir="ltr">
                {user?.email || ""}
              </p>
            </div>
          </div>
          {activeYt && <Badge tone="emerald">قناة مربوطة</Badge>}
        </section>

        {/* 2. ربط قناة يوتيوب */}
        <section id="connect" className="vanta-bento-tile bg-[#141414]">
          <div
            className={`px-4 pt-4 pb-3 flex items-center justify-between gap-2 ${
              activeYt ? "bg-[#C4FF00] text-[#050505]" : "bg-[#1D1D1D] text-[#FFFFFF]"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                  activeYt ? "bg-[#050505] text-[#C4FF00]" : "bg-[#141414] text-[#C4FF00]"
                }`}
              >
                <PlaySquare className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-[16px] font-bold">قناة يوتيوب</h2>
                <p
                  className={`text-[12px] truncate ${
                    activeYt ? "text-[#050505]/75 font-semibold" : "text-[#9A9A9A]"
                  }`}
                >
                  {activeYt
                    ? activeYt.account_name || activeYt.account_handle || activeYt.external_account_id
                    : "قراءة فقط لعرض أداء فيديوهاتك"}
                </p>
              </div>
            </div>
            {activeYt && <span className="w-2.5 h-2.5 rounded-full bg-[#050505] vanta-pulse-dot" />}
          </div>

          <WaveDivider
            topColor={activeYt ? "#C4FF00" : "#1D1D1D"}
            bottomColor="#141414"
            height={16}
            parallax={Boolean(activeYt)}
          />

          <div className="p-4 pt-1 space-y-3">
            {activeYt ? (
              <>
                {ytSummary?.videos_count > 0 && (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <bdi className="block text-[18px] font-bold font-display text-[#FFFFFF]">
                        {formatNumber(ytSummary.total_impressions || 0)}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">الظهور</span>
                    </div>
                    <div className="border-x border-[#2A2A2A]/70">
                      <bdi className="block text-[18px] font-bold font-display text-[#C4FF00]">
                        {ytSummary.avg_ctr !== null ? `${ytSummary.avg_ctr}%` : "—"}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">نسبة النقر</span>
                    </div>
                    <div>
                      <bdi className="block text-[18px] font-bold font-display text-[#FFFFFF]">
                        {ytSummary.avg_watch_sec !== null ? `${ytSummary.avg_watch_sec}ث` : "—"}
                      </bdi>
                      <span className="text-[12px] text-[#9A9A9A]">المشاهدة</span>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={ytSyncing}
                    onClick={() => handleSyncYouTube(activeYt.id)}
                    className="min-h-[44px] px-3 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-4 h-4 ${ytSyncing ? "animate-spin" : ""}`} />
                    <span>{ytSyncing ? "جاري..." : "تحديث الأرقام"}</span>
                  </button>
                  <Link
                    href="/channel"
                    className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[#FFFFFF] text-[13px] font-bold flex items-center justify-center gap-1.5"
                  >
                    <BarChart3 className="w-4 h-4 text-[#C4FF00]" />
                    <span>عرض قناتي</span>
                  </Link>
                </div>

                <button
                  type="button"
                  disabled={ytBusy}
                  onClick={() => handleDisconnectYouTube(activeYt.id)}
                  className="w-full min-h-[44px] text-[13px] font-semibold text-[#9A9A9A] hover:text-[#FF2357]"
                >
                  فصل القناة (مع حفظ السجل القديم)
                </button>
              </>
            ) : (
              <PrimaryButton loading={ytBusy} onClick={handleConnectYouTube} className="rounded-full">
                <Link2 className="w-4 h-4" />
                <span>اربط قناة يوتيوب</span>
              </PrimaryButton>
            )}
          </div>
        </section>

        {/* 3. المنصات الاجتماعية المفعّلة فقط */}
        {visibleSocials.length > 0 && (
          <section className="vanta-tonal-card p-4 space-y-2">
            <div className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF] pb-1">
              <Globe className="w-4 h-4 text-[#C4FF00]" />
              <span>منصات تانية</span>
            </div>
            <div className="divide-y divide-[#2A2A2A]/70">
              {visibleSocials.map((plat) => {
                const activeConn = (mpStatus?.connections || []).find(
                  (c: any) => c.platform === plat && c.status === "active"
                );
                const label = PLATFORM_NAMES[plat];
                const busy = mpBusyPlat === plat;

                return (
                  <div key={plat} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[15px] font-bold text-[#FFFFFF]">{label}</span>
                        {activeConn && <Badge tone="emerald">متصل</Badge>}
                      </div>
                      <p className="text-[12px] text-[#9A9A9A] truncate mt-0.5">
                        {activeConn
                          ? activeConn.account_name || activeConn.external_account_id
                          : "جاهز للربط"}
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
                              await multiPlatformApi.syncNow(plat, activeConn.id);
                              showToast(`تم تحديث ${label}`);
                              await refreshConnections();
                            } catch (err: any) {
                              showToast(err?.message || `تعذر تحديث ${label}`);
                            } finally {
                              setMpBusyPlat(null);
                            }
                          }}
                          className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[12px] font-bold text-[#C4FF00]"
                        >
                          تحديث
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setMpBusyPlat(plat);
                            try {
                              await multiPlatformApi.disconnect(plat, activeConn.id);
                              await refreshConnections();
                              showToast(`تم فصل ${label}`);
                            } finally {
                              setMpBusyPlat(null);
                            }
                          }}
                          className="min-h-[44px] px-3 rounded-full bg-[#1D1D1D] text-[12px] font-bold text-[#FF2357]"
                        >
                          فصل
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setMpBusyPlat(plat);
                          try {
                            const d = await multiPlatformApi.getConnectUrl(plat);
                            if (d?.auth_url && typeof window !== "undefined") {
                              window.location.href = d.auth_url;
                            }
                          } catch (err: any) {
                            showToast(err?.message || "الربط مش متاح دلوقتي");
                          } finally {
                            setMpBusyPlat(null);
                          }
                        }}
                        className="min-h-[44px] px-4 rounded-full bg-[#C4FF00] text-[#050505] text-[13px] font-bold shrink-0"
                      >
                        ربط
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. مفتاح يوتيوب الشخصي */}
        <section id="api-key" className="vanta-tonal-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
              <KeyRound className="w-4 h-4 text-[#C4FF00]" />
              <span>مفتاح يوتيوب الشخصي</span>
            </span>
            <Badge tone={user?.has_youtube_key ? "emerald" : "neutral"}>
              {user?.has_youtube_key ? "مفعّل" : "اختياري"}
            </Badge>
          </div>
          <p className="text-[13px] text-[#9A9A9A]">
            يديك حصة بحث مستقلة لـ «الأفكار» و«فحص القناة».
          </p>
          <SecondaryButton onClick={() => setApiKeySheetOpen(true)} className="rounded-full">
            {user?.has_youtube_key ? "تغيير أو مسح المفتاح" : "إضافة مفتاح شخصي"}
          </SecondaryButton>
        </section>

        {/* 5. أدوات شخصية إضافية: المصاريف والميزانية (اختيارية ومفصولة عن الرئيسية) */}
        <Link
          href="/money"
          className="block vanta-bento-tile bg-[#141414] px-4 py-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-[12px] bg-[#1D1D1D] text-[#C4FF00] flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold text-[#FFFFFF]">المصاريف والميزانية الشخصية</h2>
              <p className="text-[12px] text-[#9A9A9A] truncate">
                {Number(user?.salary_amount ?? 0) > 0
                  ? `المرتب: ${formatMoney(user.salary_amount, 0)} ج.م · مصروفات وأقساط`
                  : "تتبع مصاريفك وأقساطك والتسجيل بالصوت"}
              </p>
            </div>
          </div>
          <ChevronLeft className="w-5 h-5 text-[#9A9A9A] shrink-0" />
        </Link>

        {/* 6. التنبيهات وتذكيرات الفيديوهات */}
        <section id="reminders" className="vanta-tonal-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-[15px] font-bold text-[#FFFFFF]">
              <BellRing className="w-4 h-4 text-[#C4FF00]" />
              <span>التنبيهات وتذكير الفيديوهات</span>
            </span>
            <Badge tone={notifPerm === "granted" ? "emerald" : notifPerm === "denied" ? "rose" : "neutral"}>
              {notifPerm === "granted"
                ? "مفعّلة"
                : notifPerm === "denied"
                  ? "مقفولة"
                  : notifPerm === "unsupported"
                    ? "غير مدعوم"
                    : "محتاجة تفعيل"}
            </Badge>
          </div>

          {/* التذكير اليومي */}
          <div className="rounded-[12px] bg-[#050505] p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-[#FFFFFF]">تذكير يومي لقناتك</p>
              <p className="text-[12px] text-[#9A9A9A]">يفكّرك بخطوتك اليومية في ميعاد ثابت</p>
            </div>
            <button
              type="button"
              onClick={() => updateRemSetting({ dailyEnabled: !remSettings.dailyEnabled })}
              className={`min-h-[44px] px-3.5 rounded-full text-[12px] font-bold shrink-0 ${
                remSettings.dailyEnabled
                  ? "bg-[#C4FF00] text-[#050505]"
                  : "bg-[#1D1D1D] text-[#9A9A9A]"
              }`}
            >
              {remSettings.dailyEnabled ? "شغّال" : "متوقف"}
            </button>
          </div>

          {remSettings.dailyEnabled && (
            <div className="flex items-center justify-between gap-2 px-1">
              <label className="text-[13px] text-[#9A9A9A]">ميعاد التذكير اليومي</label>
              <input
                type="time"
                value={remSettings.dailyTime}
                onChange={(e) => updateRemSetting({ dailyTime: e.target.value })}
                className="clean-input min-h-[44px] px-3 text-[13px] font-display"
              />
            </div>
          )}

          {/* التذكير الافتراضي قبل ميعاد الفيديو */}
          <div className="space-y-1.5">
            <p className="text-[12px] font-semibold text-[#9A9A9A]">قبل ميعاد أي فيديو مجدول بـ:</p>
            <div className="grid grid-cols-4 gap-1.5">
              {LEAD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateRemSetting({ defaultLeadMinutes: opt.value as LeadMinutes })}
                  className={`min-h-[44px] px-1 rounded-full text-[12px] font-bold ${
                    remSettings.defaultLeadMinutes === opt.value
                      ? "bg-[#C4FF00] text-[#050505]"
                      : "bg-[#050505] text-[#9A9A9A]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {notifPerm === "default" && (
            <SecondaryButton onClick={handleRequestNotif} className="rounded-full">
              فعّل إشعارات المتصفح
            </SecondaryButton>
          )}
          {notifPerm === "granted" && (
            <SecondaryButton onClick={handleTestNotif} className="rounded-full">
              ابعت تنبيه تجريبي
            </SecondaryButton>
          )}
          {notifPerm === "denied" && (
            <SecondaryButton onClick={() => setHowToOpenNotif(true)} className="rounded-full">
              إزاي أفتح التنبيهات؟
            </SecondaryButton>
          )}
          <p className="text-[12px] text-[#9A9A9A] leading-relaxed">
            لضمان إن التنبيه يرن حتى لو التطبيق والموبايل مقفولين، استخدم زر «تقويم الموبايل» جوه أي غرفة فيديو.
          </p>
        </section>

        {/* 7. التطبيق والخصوصية */}
        <section className="vanta-tonal-card px-4 py-2 divide-y divide-[#2A2A2A]/70 text-[15px]">
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="w-full min-h-[48px] flex items-center justify-between text-right"
            >
              <span className="text-[#FFFFFF]">ثبّت التطبيق على الشاشة</span>
              <span className="text-[#C4FF00] font-bold">ثبّت</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (window as any).showVantaOnboarding?.()}
            className="w-full min-h-[48px] flex items-center justify-between text-right text-[#FFFFFF]"
          >
            <span>أعد عرض جولة التعريف</span>
            <ChevronLeft className="w-4 h-4 text-[#9A9A9A]" />
          </button>
          <Link href="/terms" className="min-h-[48px] flex items-center justify-between text-[#FFFFFF]">
            <span>الشروط والأحكام</span>
            <ChevronLeft className="w-4 h-4 text-[#9A9A9A]" />
          </Link>
          <Link href="/privacy" className="min-h-[48px] flex items-center justify-between text-[#FFFFFF]">
            <span>سياسة الخصوصية</span>
            <ChevronLeft className="w-4 h-4 text-[#9A9A9A]" />
          </Link>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="w-full min-h-[48px] flex items-center justify-between text-right text-[#FFFFFF]"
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
            className="w-full min-h-[48px] flex items-center justify-between text-right text-[#FF2357]"
          >
            <span>احذف حسابي</span>
            <ChevronLeft className="w-4 h-4 text-[#FF2357]" />
          </button>
        </section>

        <SecondaryButton onClick={() => setLogoutSheetOpen(true)} className="rounded-full">
          تسجيل الخروج
        </SecondaryButton>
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
        title="مفتاح يوتيوب الشخصي"
      >
        <p className="text-[14px] text-[#9A9A9A] leading-relaxed">
          يتخزّن مشفّراً بالكامل في حسابك ويُستخدم فقط لطلبات البحث الخاصة بيك.
        </p>
        <form onSubmit={handleSaveApiKey} className="space-y-3">
          <FormField label="المفتاح الجديد">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              dir="ltr"
              className="w-full min-h-[48px] px-3 bg-transparent text-[15px] text-[#FFFFFF] outline-none"
            />
          </FormField>
          <PrimaryButton
            type="submit"
            loading={savingApiKey}
            disabled={!apiKeyInput.trim()}
            className="rounded-full"
          >
            حفظ المفتاح
          </PrimaryButton>
          {user?.has_youtube_key && (
            <SecondaryButton disabled={savingApiKey} onClick={handleClearApiKey} className="rounded-full">
              مسح المفتاح الشخصي
            </SecondaryButton>
          )}
        </form>
      </Sheet>

      <Sheet
        open={howToOpenNotif}
        onClose={() => setHowToOpenNotif(false)}
        title="إزاي تفتح التنبيهات؟"
      >
        <ol className="space-y-2 text-[14px] text-[#9A9A9A] list-decimal pr-5">
          <li>اضغط على علامة القفل جنب عنوان الموقع فوق.</li>
          <li>اختار «الإشعارات» أو «الأذونات».</li>
          <li>غيّرها إلى «سماح»، وبعدها اعمل تحديث للصفحة.</li>
        </ol>
        <PrimaryButton onClick={() => setHowToOpenNotif(false)} className="rounded-full">
          تمام
        </PrimaryButton>
      </Sheet>

      <Sheet
        open={deleteSheetOpen}
        onClose={() => setDeleteSheetOpen(false)}
        title="حذف الحساب نهائياً"
      >
        <p className="text-[14px] text-[#9A9A9A]">
          كل بياناتك هتتمسح نهائياً ومفيش رجوع. اكتب كلمة «احذف» للتأكيد.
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
            className="w-full min-h-[48px] px-3 bg-transparent text-[16px] text-[#FFFFFF] outline-none"
          />
        </FormField>
        <div className="space-y-2">
          <PrimaryButton
            loading={deleting}
            onClick={handleDeleteAccount}
            className="rounded-full bg-[#FF2357] text-[#FFFFFF]"
          >
            احذف الحساب نهائياً
          </PrimaryButton>
          <SecondaryButton onClick={() => setDeleteSheetOpen(false)} className="rounded-full">
            إلغاء
          </SecondaryButton>
        </div>
      </Sheet>

      <Sheet open={logoutSheetOpen} onClose={() => setLogoutSheetOpen(false)} title="تسجيل الخروج">
        <p className="text-[15px] text-[#9A9A9A]">متأكد إنك عايز تخرج من حسابك؟</p>
        <div className="space-y-2">
          <PrimaryButton onClick={handleLogout} className="rounded-full">
            تأكيد الخروج
          </PrimaryButton>
          <SecondaryButton onClick={() => setLogoutSheetOpen(false)} className="rounded-full">
            إلغاء
          </SecondaryButton>
        </div>
      </Sheet>
    </div>
  );
}
