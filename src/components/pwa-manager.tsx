"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, WifiOff, X } from "lucide-react";
import { RiwaqLogo } from "./riwaq-logo";
import { useI18n } from "./i18n-provider";
import { INSTALL_MESSAGES, type InstallGuide } from "@/lib/install-i18n";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    /** Set by the inline script in the root layout. */
    riwaqInstallPrompt?: BeforeInstallPromptEvent;
  }
}

type InstallNavigator = Navigator & {
  standalone?: boolean;
  getInstalledRelatedApps?: () => Promise<unknown[]>;
};

/** Closed for this visit only: the banner returns next time until the app is installed. */
const DISMISS_KEY = "riwaq-pwa-install-dismissed";
/** Remembered for good, because most browsers cannot tell us the app is installed. */
const INSTALLED_KEY = "riwaq-pwa-installed";

/** Open the install sheet from anywhere (e.g. the menu's "install" item). */
export const OPEN_INSTALL_EVENT = "riwaq:open-install";

function readFlag(store: "localStorage" | "sessionStorage", key: string) {
  try {
    return window[store].getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeFlag(store: "localStorage" | "sessionStorage", key: string, on: boolean) {
  try {
    if (on) window[store].setItem(key, "1");
    else window[store].removeItem(key);
  } catch {
    // storage may be blocked
  }
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as InstallNavigator).standalone === true
  );
}

function detectBrowser(): { guide: InstallGuide; desktopChromium: boolean } {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; touch support gives it away.
  const isIos =
    /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isMobile = isIos || /Android|Mobile/i.test(ua);
  const isChromium = /Chrome\//.test(ua);
  // Pages opened inside Telegram, Facebook… cannot install anything.
  const isInApp =
    /FBAN|FBAV|Instagram|Telegram|; wv\)/.test(ua) || (isIos && !/Safari\//.test(ua));

  let guide: InstallGuide = "menu";
  if (isInApp) guide = "inApp";
  else if (isIos) guide = "ios";
  else if (!isMobile && /Firefox\//.test(ua)) guide = "firefoxDesktop";
  else if (!isMobile && !isChromium && /Safari\//.test(ua)) guide = "macSafari";
  return { guide, desktopChromium: isChromium && !isMobile };
}

export function PwaManager() {
  const { t, locale } = useI18n();
  const text = INSTALL_MESSAGES[locale];
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [guide, setGuide] = useState<InstallGuide>("menu");
  const [offered, setOffered] = useState(false);
  const [forced, setForced] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [delayElapsed, setDelayElapsed] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // ignore registration errors on unsupported contexts
        });
    }

    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);

    let cancelled = false;
    const browser = detectBrowser();
    setGuide(browser.guide);

    // A short pause so the first impression stays uncluttered
    const timer = window.setTimeout(() => setDelayElapsed(true), 4000);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Browsers only offer this while the app is not installed.
      writeFlag("localStorage", INSTALLED_KEY, false);
      if (!isStandalone() && !readFlag("sessionStorage", DISMISS_KEY)) setOffered(true);
    };

    const onInstalled = () => {
      window.riwaqInstallPrompt = undefined;
      writeFlag("localStorage", INSTALLED_KEY, true);
      setDeferredPrompt(null);
      setOffered(false);
      setForced(false);
    };

    const onOpen = () => {
      if (isStandalone()) return;
      setShowSteps(true);
      setForced(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(OPEN_INSTALL_EVENT, onOpen);

    if (window.riwaqInstallPrompt) {
      onBeforeInstall(window.riwaqInstallPrompt);
    } else if (
      // Desktop Chrome/Edge always send the event unless the app is installed.
      !browser.desktopChromium &&
      !isStandalone() &&
      !readFlag("sessionStorage", DISMISS_KEY) &&
      !readFlag("localStorage", INSTALLED_KEY)
    ) {
      const related = (navigator as InstallNavigator).getInstalledRelatedApps?.() ?? [];
      Promise.resolve(related)
        .catch(() => [])
        .then((apps) => {
          if (!cancelled && apps.length === 0) setOffered(true);
        });
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(OPEN_INSTALL_EVENT, onOpen);
    };
  }, []);

  function closeBanner() {
    setOffered(false);
    setForced(false);
    setShowSteps(false);
    writeFlag("sessionStorage", DISMISS_KEY, true);
  }

  function markInstalled() {
    writeFlag("localStorage", INSTALLED_KEY, true);
    closeBanner();
  }

  async function install() {
    if (!deferredPrompt) {
      setShowSteps(true);
      return;
    }
    const prompt = deferredPrompt;
    // The browser allows each offer to be used once.
    window.riwaqInstallPrompt = undefined;
    setDeferredPrompt(null);
    closeBanner();
    try {
      await prompt.prompt();
    } catch {
      // The offer expired: fall back to the written steps.
      setShowSteps(true);
      setForced(true);
    }
  }

  // Never cover the full-screen reader or staff pages (unless asked for)
  const suppressBanner =
    /^\/books\/[^/]+\/read$/.test(pathname) || /^\/(admin|review)(\/|$)/.test(pathname);
  const visible = forced || (offered && delayElapsed && !suppressBanner);
  const stepsVisible = showSteps && !deferredPrompt;

  return (
    <>
      {isOffline && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-lg flex items-center gap-2 bg-[#2E2E30] border border-[#B5A073]/50">
          <WifiOff className="w-3.5 h-3.5 text-[#D2BE8F]" />
          <span>{t.pwa.offlineBanner}</span>
        </div>
      )}

      {visible && (
          <div className="fixed bottom-22 md:bottom-5 inset-x-4 md:end-6 md:start-auto md:max-w-sm z-40">
            <div className="riwaq-card p-4 shadow-xl border-[var(--gold)]/60 flex items-start gap-3">
              <RiwaqLogo size="sm" showText={false} />
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[var(--text-main)]">
                      {t.pwa.installTitle}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                      {text.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeBanner}
                    aria-label={t.common.close}
                    className="w-7 h-7 rounded-xl riwaq-pill-soft flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {stepsVisible ? (
                  <ol className="list-decimal ps-5 space-y-1.5 text-sm leading-relaxed text-[var(--text-main)]">
                    {text.steps[guide].map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                ) : (
                  <button
                    type="button"
                    onClick={install}
                    className="w-full min-h-11 rounded-xl text-sm font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    <Download className="w-4 h-4" aria-hidden />
                    <span>{text.button}</span>
                  </button>
                )}
                {!deferredPrompt && (
                  <button
                    type="button"
                    onClick={markInstalled}
                    className="w-full py-1.5 text-xs text-[var(--text-muted)] hover:underline cursor-pointer"
                  >
                    {text.alreadyInstalled}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
