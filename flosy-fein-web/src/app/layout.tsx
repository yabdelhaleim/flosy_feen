import type { Metadata, Viewport } from "next";
import BottomNav from "@/components/BottomNav";
import AssistantFab from "@/components/AssistantFab";
import OnboardingSlider from "@/components/OnboardingSlider";
import PhoneMockupWrapper from "@/components/PhoneMockupWrapper";
import AppUpdateBanner from "@/components/AppUpdateBanner";
import ReminderEngine from "@/components/vanta/ReminderEngine";
import "./globals.css";

export const metadata: Metadata = {
  title: "VANTA — نمو قناتك وخطتك اليومية",
  description: "تطبيق لصانع المحتوى: تعرف تنشر إيه، تفهم أداء قناتك، تمشي على خطة، وتضبط فلوسك بسهولة",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/vanta-192.png?v=vanta",
    shortcut: "/favicon.ico?v=vanta",
    apple: "/icons/vanta-192.png?v=vanta",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VANTA",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#050505",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Cairo:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
        <link rel="manifest" href="/manifest.json" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').then(
                    function(registration) {
                      console.log('VANTA ServiceWorker ready: ', registration.scope);
                    },
                    function(err) {
                      console.log('ServiceWorker error: ', err);
                    }
                  );
                });
              }
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-[#050505] text-[#FFFFFF] antialiased" suppressHydrationWarning>
        <PhoneMockupWrapper>
          <AppUpdateBanner />
          <ReminderEngine />
          {children}
          <AssistantFab />
          <BottomNav />
          <OnboardingSlider />
        </PhoneMockupWrapper>
      </body>
    </html>
  );
}
