import type { Metadata, Viewport } from "next";
import BottomNav from "@/components/BottomNav";
import PhoneMockupWrapper from "@/components/PhoneMockupWrapper";
import OnboardingSlider from "@/components/OnboardingSlider";
import AppUpdateBanner from "@/components/AppUpdateBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "VANTA — تحكم في فلوسك وأهدافك",
  description: "تطبيق ذكي لإدارة المصروفات والأقساط وتحقيق الأهداف اليومية بتصميم عصري",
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
  maximumScale: 1,
  userScalable: false,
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
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=Space+Grotesk:wght@500;700&display=swap"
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
                      console.log('Flosy Fein ServiceWorker ready: ', registration.scope);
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
      <body className="min-h-screen bg-[#050505] text-white antialiased" suppressHydrationWarning>
        <PhoneMockupWrapper>
          <AppUpdateBanner />
          <OnboardingSlider />
          {children}
          <BottomNav />
        </PhoneMockupWrapper>
      </body>
    </html>
  );
}