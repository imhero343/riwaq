"use client";

import Link from "next/link";
import { BookOpen, FileText, GraduationCap, Layers } from "lucide-react";
import { getFileUrl } from "@/lib/files";
import { useI18n } from "./i18n-provider";

export interface BookCardData {
  id: number;
  slug: string;
  title: string;
  author: string;
  description?: string | null;
  coverPath?: string | null;
  science?: { name: string; slug: string } | null;
  primaryBadge?: string | null;
  volumes?: Array<{ id: number; pdfPath?: string | null }>;
  supplements?: Array<{ id: number }>;
  studyTopicsCount?: number;
}

/**
 * Calm book card: cover, one muted context line (science · stage), title,
 * author, two-line description, and a footer with what the book offers.
 */
export function BookCard({ book, dense = false }: { book: BookCardData; dense?: boolean }) {
  const { isRtl, t } = useI18n();
  const volumeCount = book.volumes?.length ?? 0;
  const pdfCount = book.volumes?.filter((v) => Boolean(v.pdfPath)).length ?? 0;
  const studyTopicsCount = book.studyTopicsCount ?? 0;
  const hasStudy = studyTopicsCount > 0;
  const isComingSoon = !hasStudy && pdfCount === 0;
  const coverUrl = getFileUrl(book.coverPath);
  const context = [book.science?.name, book.primaryBadge].filter(Boolean).join(" · ");

  return (
    <Link
      href={`/books/${book.slug}`}
      className={`group riwaq-pill rounded-2xl ${dense ? "p-3 sm:p-4 gap-2 sm:gap-3" : "p-4 gap-3"} flex flex-col justify-between hover:border-[var(--gold)] transition ${
        isComingSoon ? "opacity-80 hover:opacity-100" : ""
      }`}
    >
      <div className="flex items-start gap-3.5">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            className={`${dense ? "w-11 h-16 sm:w-14 sm:h-20" : "w-14 h-20"} object-cover rounded-xl border border-[var(--border-soft)] shrink-0`}
          />
        ) : (
          <div
            className={`${dense ? "w-11 h-16 sm:w-14 sm:h-20" : "w-14 h-20"} rounded-xl flex items-center justify-center shrink-0 border border-[var(--border-soft)]`}
            style={{ backgroundColor: "var(--gold-soft)" }}
          >
            <BookOpen className="w-5 h-5 text-[var(--gold)]" aria-hidden />
          </div>
        )}

        <div className="min-w-0 space-y-1">
          {context && (
            <div className="text-[11px] text-[var(--gold-dark)] truncate">{context}</div>
          )}
          <h3 className="font-bold text-base leading-snug text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition line-clamp-2">
            {book.title}
          </h3>
          <p className="text-xs text-[var(--text-muted)] truncate">{book.author}</p>
          {dense && (hasStudy || pdfCount > 0) && (
            <p className="sm:hidden flex items-center gap-3 pt-0.5 text-[11px] text-[var(--text-muted)]">
              {hasStudy && (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
                  {studyTopicsCount} {t.study.topicsShort}
                </span>
              )}
              {pdfCount > 0 && (
                <span className="inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
                  PDF
                </span>
              )}
            </p>
          )}
        </div>
      </div>

      {book.description && (
        <p className={`${dense ? "hidden sm:block" : ""} text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2`}>
          {book.description}
        </p>
      )}

      <div className={`${dense ? "hidden sm:flex" : "flex"} pt-3 border-t border-[var(--border-soft)] items-center justify-between gap-2 text-xs text-[var(--text-muted)]`}>
        <div className="flex items-center gap-3 min-w-0">
          {hasStudy ? (
            <span className="inline-flex items-center gap-1 text-[var(--text-main)]">
              <GraduationCap className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
              <span>
                {studyTopicsCount} {t.study.topicsShort}
              </span>
            </span>
          ) : isComingSoon ? (
            <span>{t.home.comingSoonBadge}</span>
          ) : volumeCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
              <span>
                {volumeCount === 1
                  ? t.common.oneVolume
                  : `${volumeCount} ${t.common.volumesSuffix}`}
              </span>
            </span>
          ) : null}
          {pdfCount > 0 && (
            <span className="inline-flex items-center gap-1" title="PDF">
              <FileText className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
              <span>PDF</span>
            </span>
          )}
        </div>
        {!isComingSoon && (
          <span className="font-semibold text-[var(--gold-dark)] shrink-0">
            {hasStudy ? t.home.startStudyCta : t.common.browse} {isRtl ? "←" : "→"}
          </span>
        )}
      </div>
    </Link>
  );
}
