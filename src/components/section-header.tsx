"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useI18n } from "./i18n-provider";

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  href?: string;
  actionLabel?: string;
  icon?: React.ReactNode;
  /** Use "h1" when the header is the page title. */
  as?: "h1" | "h2";
}

/**
 * One consistent section header: icon + title on one side, "view all" on the other.
 */
export function SectionHeader({
  title,
  subtitle,
  href,
  actionLabel,
  icon,
  as: Heading = "h2",
}: SectionHeaderProps) {
  const { isRtl, t } = useI18n();
  const label = actionLabel ?? t.common.viewAll;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <span
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-[var(--gold)]"
            style={{ backgroundColor: "var(--gold-soft)" }}
            aria-hidden
          >
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <Heading className="text-base sm:text-lg font-bold text-[var(--text-main)]">{title}</Heading>
          {subtitle && (
            <p className="text-xs text-[var(--text-muted)] truncate">{subtitle}</p>
          )}
        </div>
      </div>

      {href && (
        <Link
          href={href}
          className="shrink-0 text-xs font-semibold text-[var(--gold-dark)] hover:underline underline-offset-4 inline-flex items-center gap-1"
        >
          <span>{label}</span>
          {isRtl ? (
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden />
          ) : (
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          )}
        </Link>
      )}
    </div>
  );
}
