"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { applyThemeColor } from "@/lib/theme-color";
import { useI18n } from "./i18n-provider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    applyThemeColor(next);
    try {
      localStorage.setItem("riwaq-theme", next ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? t.nav.switchToLight : t.nav.switchToDark}
      title={isDark ? t.nav.lightMode : t.nav.darkMode}
      className={`w-10 h-10 rounded-2xl flex items-center justify-center transition cursor-pointer riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)] ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[var(--gold)]" />
      ) : (
        <Moon className="w-4 h-4 text-[var(--gold-dark)]" />
      )}
    </button>
  );
}
