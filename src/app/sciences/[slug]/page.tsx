import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { db } from "@/db";
import { curriculumNodes, sciences } from "@/db/schema";
import { getNodeAncestors } from "@/lib/tree";
import { getServerLocale } from "@/lib/i18n-server";
import {
  getLocaleDir,
  localizeBook,
  localizeNode,
  localizeScience,
  MESSAGES,
} from "@/lib/i18n";
import { BookCard } from "@/components/book-card";

export const dynamic = "force-dynamic";

export default async function ScienceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [locale, rawScience, rawNodes] = await Promise.all([
    getServerLocale(),
    db.query.sciences.findFirst({
      where: eq(sciences.slug, decodeURIComponent(slug)),
      with: {
        books: {
          with: {
            science: true,
            volumes: true,
            supplements: true,
            nodeBooks: true,
          },
        },
      },
    }),
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
  ]);

  if (!rawScience) notFound();

  const t = MESSAGES[locale];
  const isRtl = getLocaleDir(locale) === "rtl";
  const science = localizeScience(rawScience, locale);
  const allNodes = rawNodes.map((n) => localizeNode(n, locale));

  const publishedBooks = rawScience.books
    .filter((b) => b.isPublished)
    .map((b) => ({
      ...localizeBook(b, locale),
      science: b.science ? localizeScience(b.science, locale) : null,
    }));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="riwaq-card p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/sciences"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--gold-dark)] hover:underline"
          >
            {isRtl ? (
              <ArrowRight className="w-3.5 h-3.5" />
            ) : (
              <ArrowLeft className="w-3.5 h-3.5" />
            )}
            <span>{t.sciences.allSciences}</span>
          </Link>
          <span
            className="px-3.5 py-1 rounded-full text-xs font-medium text-white"
            style={{ backgroundColor: "var(--gold)" }}
          >
            {publishedBooks.length} {t.common.bookSingular}
          </span>
        </div>

        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl riwaq-pill flex items-center justify-center text-[var(--gold)] shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
              {t.sciences.sciencePrefix
                ? `${t.sciences.sciencePrefix} ${science.name}`
                : science.name}
            </h1>
            {science.description && (
              <p className="text-sm text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-3xl">
                {science.description}
              </p>
            )}
          </div>
        </div>
      </div>

      {publishedBooks.length === 0 ? (
        <div className="riwaq-card p-10 text-center text-sm text-[var(--text-muted)]">
          {t.sciences.emptyScience}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {publishedBooks.map((book) => {
            const firstLink = book.nodeBooks[0];
            const badge = firstLink
              ? getNodeAncestors(allNodes, firstLink.nodeId)
                  .slice(-2)
                  .map((a) => a.name)
                  .join(" • ")
              : null;
            return (
              <BookCard key={book.id} book={{ ...book, primaryBadge: badge }} />
            );
          })}
        </div>
      )}
    </div>
  );
}
