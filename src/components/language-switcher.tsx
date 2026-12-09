"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import { LOCALE_META, LOCALES, type Locale } from "@/lib/i18n";
import { useI18n } from "./i18n-provider";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({
  variant = "surface",
  compact = false,
  className,
}: {
  variant?: "surface" | "navy";
  compact?: boolean;
  className?: string;
}) {
  const { locale, setLocale, isSwitching, t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
      return () => document.removeEventListener("mousedown", handleOutside);
    }
  }, [open]);

  const current = LOCALE_META[locale];

  async function pick(code: Locale) {
    setOpen(false);
    await setLocale(code);
  }

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        type="button"
        disabled={isSwitching}
        onClick={() => setOpen((v) => !v)}
        aria-label={t.nav.chooseLanguage}
        aria-expanded={open}
        className={cn(
          "h-10 rounded-2xl px-3 flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-60",
          variant === "navy"
            ? "bg-white/10 hover:bg-white/15 border border-white/15 text-white"
            : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
        )}
      >
        <Globe
          className={cn(
            "w-4 h-4 shrink-0",
            variant === "navy" ? "text-[#DFD0A8]" : "text-[var(--gold)]"
          )}
        />
        <span className={compact ? "hidden sm:inline" : ""}>
          {current.nativeName}
        </span>
        {compact && <span className="sm:hidden">{current.shortLabel}</span>}
        <ChevronDown
          className={cn(
            "w-3.5 h-3.5 opacity-70 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute end-0 mt-2 w-40 rounded-2xl p-1.5 shadow-xl border border-[var(--border-soft)] bg-[var(--surface)] text-[var(--text-main)] z-50 space-y-1"
        >
          {LOCALES.map((code) => {
            const meta = LOCALE_META[code];
            const active = code === locale;
            return (
              <button
                key={code}
                type="button"
                role="menuitem"
                onClick={() => pick(code)}
                className={cn(
                  "w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer",
                  active
                    ? "bg-[var(--gold)] text-white"
                    : "hover:bg-[var(--pill-soft)] text-[var(--text-main)]"
                )}
              >
                <span className="flex items-center gap-2">
                  <span>{meta.nativeName}</span>
                </span>
                {active ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <span className="text-[10px] opacity-60 font-mono">
                    {meta.shortLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
