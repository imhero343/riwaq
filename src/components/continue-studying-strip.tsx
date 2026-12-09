"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, GraduationCap } from "lucide-react";
import { getFileUrl } from "@/lib/files";
import { useI18n } from "./i18n-provider";

export interface StudyBookSummary {
  id: number;
  slug: string;
  title: string;
  author: string;
  coverPath: string | null;
  studyTopicsCount: number;
}

interface ActiveProgressItem extends StudyBookSummary {
  completedCount: number;
  pct: number;
}

export function ContinueStudyingStrip({
  books,
}: {
  books: StudyBookSummary[];
}) {
  const { isRtl, t } = useI18n();
  const [items, setItems] = useState<ActiveProgressItem[]>([]);

  useEffect(() => {
    const found: ActiveProgressItem[] = [];
    for (const book of books) {
      if (book.studyTopicsCount <= 0) continue;
      try {
        const rawProgress = localStorage.getItem(
          `riwaq-study-progress-${book.id}`
        );
        const rawLast = localStorage.getItem(
          `riwaq-study-last-topic-${book.id}`
        );
        const completedArr = rawProgress ? JSON.parse(rawProgress) : [];
        const completedCount = Array.isArray(completedArr)
          ? completedArr.length
          : 0;
        if (completedCount > 0 || rawLast) {
          const pct = Math.min(
            100,
            Math.round((completedCount / book.studyTopicsCount) * 100)
          );
          found.push({ ...book, completedCount, pct });
        }
      } catch {
        // ignore storage errors
      }
    }
    setItems(found);
  }, [books]);

  if (items.length === 0) return null;

  const arrow = isRtl ? "←" : "→";

  return (
    <section className="riwaq-card p-4 sm:p-5 space-y-3.5 border-[var(--gold)]/50">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <GraduationCap className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-bold text-sm sm:text-base text-[var(--text-main)]">
              {t.home.continueTitle}
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              {t.home.continueSubtitle}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {items.slice(0, 2).map((item) => {
          const coverUrl = getFileUrl(item.coverPath);
          return (
            <Link
              key={item.id}
              href={`/books/${item.slug}`}
              className="group riwaq-pill rounded-2xl p-3.5 flex items-center gap-3.5 hover:border-[var(--gold)] transition"
            >
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt={item.title}
                  className="w-12 h-16 object-cover rounded-xl border border-[var(--border-soft)] shrink-0"
                />
              ) : (
                <div
                  className="w-12 h-16 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: "var(--gold-soft)" }}
                >
                  <BookOpen className="w-5 h-5 text-[var(--gold)]" />
                </div>
              )}

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="font-bold text-sm text-[var(--text-main)] group-hover:text-[var(--gold-dark)] truncate">
                  {item.title}
                </div>
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>
                    {item.completedCount} {t.study.ofWord} {item.studyTopicsCount}{" "}
                    {t.study.topicsShort}
                  </span>
                  <span className="font-bold text-[var(--gold-dark)]">
                    {item.pct}%
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(item.pct, 6)}%`,
                      backgroundColor: "var(--gold)",
                    }}
                  />
                </div>
              </div>

              <span
                className="px-3 py-2 rounded-xl text-xs font-bold text-white shrink-0"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {t.home.resumeStudy} {arrow}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
