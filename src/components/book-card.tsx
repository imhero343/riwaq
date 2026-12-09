"use client";

import Link from "next/link";
import { BookOpen, FileText, Layers, Sparkles } from "lucide-react";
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
}

export function BookCard({ book }: { book: BookCardData }) {
  const { isRtl, t } = useI18n();
  const volumeCount = book.volumes?.length ?? 0;
  const pdfCount = book.volumes?.filter((v) => Boolean(v.pdfPath)).length ?? 0;
  const supplementCount = book.supplements?.length ?? 0;
  const coverUrl = getFileUrl(book.coverPath);

  return (
    <Link
      href={`/books/${book.slug}`}
      className="group riwaq-pill rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 hover:border-[var(--gold)] transition-all duration-200 hover:-translate-y-0.5"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {book.primaryBadge && (
              <span
                className="px-3 py-1 rounded-full text-xs font-medium text-white max-w-[200px] truncate"
                style={{ backgroundColor: "var(--gold)" }}
              >
                {book.primaryBadge}
              </span>
            )}
            {book.science && (
              <span className="px-3 py-1 rounded-full text-xs font-medium riwaq-pill-soft text-[var(--text-muted)]">
                {book.science.name}
              </span>
            )}
          </div>
          {pdfCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--gold-dark)]">
              <FileText className="w-3.5 h-3.5" />
              <span>PDF</span>
            </span>
          )}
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
        <div className="flex items-center gap-3">
          {volumeCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>
                {volumeCount === 1
                  ? t.common.oneVolume
                  : `${volumeCount} ${t.common.volumesSuffix}`}
              </span>
            </span>
          )}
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
          className={`font-medium text-[var(--gold-dark)] transition-transform ${
            isRtl ? "group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5"
          }`}
        >
          {t.common.browse} {isRtl ? "←" : "→"}
        </span>
      </div>
    </Link>
  );
}
