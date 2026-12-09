"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_LOCALE,
  getLocaleDir,
  MESSAGES,
  type Locale,
} from "@/lib/i18n";

interface I18nContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  isRtl: boolean;
  t: (typeof MESSAGES)[Locale];
  isSwitching: boolean;
  setLocale: (next: Locale) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue>({
  locale: DEFAULT_LOCALE,
  dir: "rtl",
  isRtl: true,
  t: MESSAGES[DEFAULT_LOCALE],
  isSwitching: false,
  setLocale: async () => {},
});

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const [isPending, startTransition] = useTransition();
  const [saving, setSaving] = useState(false);

  const setLocale = useCallback(
    async (next: Locale) => {
      if (next === locale) return;
      setSaving(true);
      setLocaleState(next);

      const nextDir = getLocaleDir(next);
      if (typeof document !== "undefined") {
        document.documentElement.lang = next;
        document.documentElement.dir = nextDir;
      }

      try {
        await fetch("/api/locale", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ locale: next }),
        });
      } finally {
        setSaving(false);
        startTransition(() => {
          router.refresh();
        });
      }
    },
    [locale, router]
  );

  const dir = getLocaleDir(locale);

  return (
    <I18nContext.Provider
      value={{
        locale,
        dir,
        isRtl: dir === "rtl",
        t: MESSAGES[locale],
        isSwitching: saving || isPending,
        setLocale,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
