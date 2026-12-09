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
}

/**
 * Signature floating pill section header inspired by the reference design.
 */
export function SectionHeader({
  title,
  subtitle,
  href,
  actionLabel,
  icon,
}: SectionHeaderProps) {
  const { isRtl, t } = useI18n();
  const label = actionLabel ?? t.common.viewAll;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span
          className="riwaq-pill px-5 py-2 rounded-2xl text-base sm:text-lg font-bold"
          style={{ color: "var(--gold-dark)" }}
        >
          {title}
        </span>
        {subtitle && (
          <span className="hidden sm:inline text-xs text-[var(--text-muted)]">
            {subtitle}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {icon && (
          <div className="w-10 h-10 rounded-2xl riwaq-pill flex items-center justify-center text-[var(--gold)]">
            {icon}
          </div>
        )}
        {href && (
          <Link
            href={href}
            className="riwaq-pill px-4 py-2 rounded-2xl text-xs font-semibold text-[var(--text-main)] hover:border-[var(--gold)] transition inline-flex items-center gap-1.5"
          >
            <span>{label}</span>
            {isRtl ? (
              <ArrowLeft className="w-3.5 h-3.5 text-[var(--gold)]" />
            ) : (
              <ArrowRight className="w-3.5 h-3.5 text-[var(--gold)]" />
            )}
          </Link>
        )}
      </div>
    </div>
  );
}
