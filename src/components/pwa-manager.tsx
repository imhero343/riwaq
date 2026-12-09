"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, WifiOff, X } from "lucide-react";
import { RiwaqLogo } from "./riwaq-logo";
import { useI18n } from "./i18n-provider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "riwaq-pwa-install-dismissed";

export function PwaManager() {
  const { t } = useI18n();
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(true);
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

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    let wasDismissed = false;
    try {
      wasDismissed = sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      // ignore
    }

    if (!isStandalone && !wasDismissed) {
      setDismissed(false);
      const ua = window.navigator.userAgent;
      const isIos = /iPad|iPhone|iPod/.test(ua);
      const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
      if (isIos && isSafari) {
        setShowIosHint(true);
      }
    }

    // Wait 10 seconds before showing install banner so first impression stays uncluttered
    const timer = window.setTimeout(() => setDelayElapsed(true), 10000);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!wasDismissed) setDismissed(false);
    };

    const onInstalled = () => {
      setDeferredPrompt(null);
      setShowIosHint(false);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  function dismissBanner() {
    setDismissed(true);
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
    }
  }

  // Never interrupt active study reading or admin management
  const suppressBanner =
    pathname.startsWith("/books/") || pathname.startsWith("/admin");

  return (
    <>
      {isOffline && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-semibold text-white shadow-lg flex items-center gap-2 bg-[#2E2E30] border border-[#B5A073]/50">
          <WifiOff className="w-3.5 h-3.5 text-[#D2BE8F]" />
          <span>{t.pwa.offlineBanner}</span>
        </div>
      )}

      {!dismissed &&
        delayElapsed &&
        !suppressBanner &&
        (deferredPrompt || showIosHint) && (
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
                      {deferredPrompt
                        ? t.pwa.installDescNative
                        : t.pwa.installDescIos}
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

                {deferredPrompt ? (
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
                    <Share className="w-3.5 h-3.5" />
                    <span>{t.pwa.iosStep}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
}
