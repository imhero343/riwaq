"use client";

import Link from "next/link";
import {
  BookOpen,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  Sparkles,
} from "lucide-react";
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

export function BookCard({ book }: { book: BookCardData }) {
  const { isRtl, t } = useI18n();
  const volumeCount = book.volumes?.length ?? 0;
  const pdfCount = book.volumes?.filter((v) => Boolean(v.pdfPath)).length ?? 0;
  const supplementCount = book.supplements?.length ?? 0;
  const studyTopicsCount = book.studyTopicsCount ?? 0;
  const hasStudy = studyTopicsCount > 0;
  const isComingSoon = !hasStudy && pdfCount === 0;
  const coverUrl = getFileUrl(book.coverPath);

  return (
    <Link
      href={`/books/${book.slug}`}
      className={`group riwaq-pill rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-[var(--gold)] transition-all duration-200 hover:-translate-y-0.5 ${
        isComingSoon ? "opacity-85 hover:opacity-100" : ""
      }`}
    >
      <div className="space-y-3">
        {/* Top Metadata & Clear Readiness Badges */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {book.primaryBadge && (
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-medium text-white max-w-[175px] truncate"
                style={{ backgroundColor: "var(--gold)" }}
              >
                {book.primaryBadge}
              </span>
            )}
            {book.science && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium riwaq-pill-soft text-[var(--text-muted)]">
                {book.science.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasStudy && (
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white"
                style={{ backgroundColor: "var(--navy)" }}
              >
                <GraduationCap className="w-3 h-3 text-[#DFD0A8]" />
                <span>{t.home.studyReadyBadge}</span>
              </span>
            )}
            {pdfCount > 0 && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold text-[var(--gold-dark)]"
                style={{ backgroundColor: "var(--gold-soft)" }}
              >
                <FileText className="w-3 h-3" />
                <span>PDF</span>
              </span>
            )}
            {isComingSoon && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium riwaq-pill-soft text-[var(--text-muted)]">
                <Clock className="w-3 h-3" />
                <span>{t.home.comingSoonBadge}</span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={book.title}
              className="w-14 h-20 object-cover rounded-2xl border border-[var(--border-soft)] shrink-0"
            />
          ) : (
            <div
              className="w-12 h-16 rounded-2xl flex items-center justify-center shrink-0 border border-[var(--border-soft)]"
              style={{ backgroundColor: "var(--gold-soft)" }}
            >
              <BookOpen className="w-5 h-5 text-[var(--gold)]" />
            </div>
          )}

          <div className="min-w-0 space-y-1">
            <h3 className="font-bold text-base leading-snug text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition line-clamp-2">
              {book.title}
            </h3>
            <p className="text-xs text-[var(--text-muted)] truncate">{book.author}</p>
          </div>
        </div>

        {book.description && (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
            {book.description}
          </p>
        )}
      </div>

      <div className="pt-3 border-t border-[var(--border-soft)] flex items-center justify-between text-xs text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-2.5">
          {hasStudy ? (
            <span className="inline-flex items-center gap-1 text-[var(--text-main)] font-medium">
              <GraduationCap className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>
                {studyTopicsCount} {t.study.topicsShort}
              </span>
            </span>
          ) : volumeCount > 0 ? (
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>
                {volumeCount === 1
                  ? t.common.oneVolume
                  : `${volumeCount} ${t.common.volumesSuffix}`}
              </span>
            </span>
          ) : null}
          {supplementCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>
                {supplementCount} {t.common.supplementSuffix}
              </span>
            </span>
          )}
        </div>
        <span
          className={`font-semibold text-[var(--gold-dark)] transition-transform shrink-0 ${
            isRtl ? "group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5"
          }`}
        >
          {hasStudy ? t.home.startStudyCta : t.common.browse}{" "}
          {isRtl ? "←" : "→"}
        </span>
      </div>
    </Link>
  );
}
