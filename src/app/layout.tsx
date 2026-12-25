import { cookies } from "next/headers";
import Script from "next/script";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Amiri, Vazirmatn } from "next/font/google";
import "./globals.css";
import { SiteShell } from "@/components/site-shell";
import { getCurrentUser } from "@/lib/auth";
import { getContactInfo } from "@/lib/site-settings";
import { PwaManager } from "@/components/pwa-manager";
import { NavigationProgress } from "@/components/navigation-progress";
import { I18nProvider } from "@/components/i18n-provider";
import { getServerLocale } from "@/lib/i18n-server";
import { getLocaleDir, MESSAGES } from "@/lib/i18n";
import { siteUrl } from "@/lib/site-url";
import { THEME_COLOR } from "@/lib/theme-color";

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-vazirmatn",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-amiri",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // No themeColor here: THEME_INIT_SCRIPT sets it from the reader's own choice.
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  const brand = MESSAGES[locale].brand;

  return {
    metadataBase: new URL(siteUrl()),
    applicationName: brand.name,
    // Link previews (WhatsApp, Telegram, search results).
    openGraph: {
      type: "website",
      siteName: brand.name,
      title: brand.siteTitle,
      description: brand.siteDescription,
      locale: locale === "fa" ? "fa_IR" : locale === "en" ? "en_US" : "ar_IQ",
      images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: brand.name }],
    },
    twitter: { card: "summary", title: brand.siteTitle, description: brand.siteDescription },
    title: {
      default: brand.siteTitle,
      template: `%s | ${brand.name}`,
    },
    description: brand.siteDescription,
    appleWebApp: {
      capable: true,
      title: brand.name,
      statusBarStyle: "black-translucent",
    },
    formatDetection: {
      telephone: false,
    },
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
  };
}

/** Visitor statistics (Umami, self-hosted, no cookies). Set on the VPS only. */
const UMAMI_WEBSITE_ID = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ?? "";

// Private areas are never counted.
const UMAMI_FILTER_SCRIPT = `
window.riwaqUmamiFilter = function (type, payload) {
  try {
    var p = new URL(payload.url, location.origin).pathname;
    if (/^\\/(admin|account|review|login|register)(\\/|$)/.test(p)) return false;
  } catch (e) {}
  return payload;
};`;

const THEME_INIT_SCRIPT = `
(function(){
  var dark = false;
  try { dark = localStorage.getItem('riwaq-theme') === 'dark'; } catch (e) {}
  if (dark) document.documentElement.classList.add('dark');
  var meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = dark ? '${THEME_COLOR.dark}' : '${THEME_COLOR.light}';
  document.head.appendChild(meta);
})();
`;

// Browsers may offer installation before React has loaded; keep the offer for PwaManager.
const INSTALL_CAPTURE_SCRIPT = `
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  window.riwaqInstallPrompt = e;
});`;

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getServerLocale();
  // Cheap presence check (no DB hit): admin links are only a convenience, /admin still checks auth.
  // Only look the user up when a session cookie exists (most visitors have none).
  const hasSession = Boolean((await cookies()).get("riwaq_session")?.value);
  const me = hasSession ? await getCurrentUser().catch(() => null) : null;
  const account = me ? { name: me.name, isStaff: me.role === "admin" || me.role === "editor" } : null;
  const dir = getLocaleDir(locale);

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={`${plexArabic.variable} ${vazirmatn.variable} ${amiri.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
      </head>
      <body className="antialiased">
        <NavigationProgress />
        <I18nProvider initialLocale={locale}>
          <SiteShell account={account} contact={await getContactInfo()}>{children}</SiteShell>
          <PwaManager />
        </I18nProvider>
        {UMAMI_WEBSITE_ID && (
          <>
            <script dangerouslySetInnerHTML={{ __html: UMAMI_FILTER_SCRIPT }} />
            <Script
              src="/u/script.js"
              data-website-id={UMAMI_WEBSITE_ID}
              data-host-url="/u"
              data-before-send="riwaqUmamiFilter"
              data-do-not-track="true"
              strategy="afterInteractive"
            />
          </>
        )}
      </body>
    </html>
  );
}
