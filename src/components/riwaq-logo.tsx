"use client";

import { cn } from "@/lib/utils";
import { useI18n } from "./i18n-provider";

interface RiwaqLogoProps {
  size?: "sm" | "md" | "lg";
  showText?: boolean;
  lightText?: boolean;
  className?: string;
}

/**
 * Riwaq Brand Logo #3 ("القوس والخط"):
 * Minimalist Islamic arch fused with sweeping calligraphic Ra and twin Qaf dots
 * inside the signature warm muted-gold rounded tile.
 */
export function RiwaqLogo({
  size = "md",
  showText = true,
  lightText = false,
  className,
}: RiwaqLogoProps) {
  const { t } = useI18n();
  const tileSizes = {
    sm: "w-10 h-10 rounded-xl",
    md: "w-11 h-11 rounded-2xl",
    lg: "w-14 h-14 rounded-2xl",
  };

  return (
    <div className={cn("inline-flex items-center gap-3 select-none", className)}>
      <div
        className={cn(
          "flex items-center justify-center shrink-0 shadow-sm",
          tileSizes[size]
        )}
        style={{ backgroundColor: "#B5A073" }}
      >
        <svg viewBox="0 0 64 64" className="w-[78%] h-[78%]" fill="none" aria-hidden="true">
          <path
            d="M45 41V29C45 20.5 39 16 32 13C25 16 19 20.5 19 29V35"
            stroke="#FFFFFF"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M48 41.5C41.5 50 28 52 15 46"
            stroke="#FFFFFF"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <circle cx="28.3" cy="29.5" r="2.6" fill="#FFFFFF" />
          <circle cx="35.7" cy="29.5" r="2.6" fill="#FFFFFF" />
        </svg>
      </div>

      {showText && (
        <div className="leading-tight">
          <div
            className={cn(
              "font-bold tracking-tight",
              size === "lg" ? "text-2xl" : "text-lg",
              lightText ? "text-white" : "text-[var(--text-main)]"
            )}
          >
            {t.brand.name}
          </div>
          <div
            className={cn(
              "text-xs",
              lightText ? "text-[#D2C29B]" : "text-[var(--text-muted)]"
            )}
          >
            {t.brand.tagline}
          </div>
        </div>
      )}
    </div>
  );
}
