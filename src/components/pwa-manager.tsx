"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, MoreVertical, Share, WifiOff, X } from "lucide-react";
import { RiwaqLogo } from "./riwaq-logo";
import { useI18n } from "./i18n-provider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "riwaq-pwa-install-dismissed";

/** Open the install sheet from anywhere (e.g. the menu's "install" item). */
export const OPEN_INSTALL_EVENT = "riwaq:open-install";

type InstallMode = "native" | "ios" | "other";

function detectPlatform() {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const ua = nav.userAgent;
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
  // iPadOS reports itself as a Mac; touch support gives it away.
  const isIos =
    /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isMobile = isIos || /Android|Mobile/i.test(ua);
  return { standalone, isIos, isMobile };
}

export function PwaManager() {
  const { t } = useI18n();
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<InstallMode | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [forced, setForced] = useState(false);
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

    const { standalone, isIos, isMobile } = detectPlatform();

    let wasDismissed = false;
    try {
      wasDismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // ignore
    }

    if (!standalone) {
      // Every browser on iPhone/iPad installs through its Share sheet; other
      // phones without the native prompt get the browser-menu instructions.
      if (isIos) setMode("ios");
      else if (isMobile) setMode("other");
      if (!wasDismissed && isMobile) setDismissed(false);
    }

    // A short pause so the first impression stays uncluttered
    const timer = window.setTimeout(() => setDelayElapsed(true), 4000);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setMode("native");
      if (!wasDismissed) setDismissed(false);
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      setMode(null);
      setDismissed(true);
      setForced(false);
    };

    const onOpen = () => {
      if (detectPlatform().standalone) return;
      setMode((m) => m ?? (detectPlatform().isIos ? "ios" : "other"));
      setForced(true);
      setDismissed(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    window.addEventListener(OPEN_INSTALL_EVENT, onOpen);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.removeEventListener(OPEN_INSTALL_EVENT, onOpen);
    };
  }, []);

  function dismissBanner() {
    setDismissed(true);
    setForced(false);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore
    }
  }

  async function triggerInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setDismissed(true);
      setForced(false);
    }
  }

  // Never interrupt active study reading or admin management (unless asked for)
  const suppressBanner =
    !forced && (pathname.startsWith("/books/") || pathname.startsWith("/admin"));
  const visible = !dismissed && mode !== null && (forced || delayElapsed) && !suppressBanner;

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
                      {mode === "native"
                        ? t.pwa.installDescNative
                        : mode === "ios"
                          ? t.pwa.installDescIos
                          : t.pwa.installDescOther}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={dismissBanner}
                    aria-label={t.common.close}
                    className="w-7 h-7 rounded-xl riwaq-pill-soft flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {mode === "native" && deferredPrompt ? (
                  <button
                    type="button"
                    onClick={triggerInstall}
                    className="w-full py-2 rounded-xl text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-95"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.pwa.installBtn}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--gold-dark)]">
                    {mode === "ios" ? (
                      <Share className="w-3.5 h-3.5" />
                    ) : (
                      <MoreVertical className="w-3.5 h-3.5" />
                    )}
                    <span>{mode === "ios" ? t.pwa.iosStep : t.pwa.otherStep}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
