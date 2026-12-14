import type { Metadata } from "next";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  books,
  curriculumNodes,
  nodeBooks,
  sciences,
  studyTopics,
} from "@/db/schema";
import { normalizeArabic } from "@/lib/arabic";
import {
  buildHierarchyTree,
  flattenTreeForSelect,
  getDescendantNodeIds,
  getNodeAncestors,
} from "@/lib/tree";
import { getServerLocale } from "@/lib/i18n-server";
import {
  localizeBook,
  localizeNode,
  localizeScience,
  MESSAGES,
} from "@/lib/i18n";
import { BookCard } from "@/components/book-card";
import { SearchControls } from "@/components/search-controls";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return { title: MESSAGES[locale].search.pageTitle };
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    node?: string;
    science?: string;
    pdf?: string;
    study?: string;
  }>;
}) {
  const sp = await searchParams;
  const queryText = (sp.q ?? "").trim();
  const nodeSlug = (sp.node ?? "").trim();
  const scienceSlug = (sp.science ?? "").trim();
  const onlyPdf = sp.pdf === "1";
  const onlyStudy = sp.study === "1";

  const [locale, rawNodes, allLinks, rawSciences, topicBookRows] =
    await Promise.all([
      getServerLocale(),
      db
        .select()
        .from(curriculumNodes)
        .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
      db
        .select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId })
        .from(nodeBooks),
      db.select().from(sciences).orderBy(asc(sciences.sortOrder)),
      db
        .select({
          bookId: studyTopics.bookId,
          language: studyTopics.language,
        })
        .from(studyTopics),
    ]);

  const t = MESSAGES[locale];
  const allNodes = rawNodes.map((n) => localizeNode(n, locale));
  const allSciences = rawSciences.map((s) => localizeScience(s, locale));

  // Count distinct study topics per book (prefer active locale if available, else Arabic count)
  const studyTopicCountByBook = new Map<number, number>();
  const localeCounts = new Map<number, number>();
  const arCounts = new Map<number, number>();
  for (const row of topicBookRows) {
    if (row.language === locale) {
      localeCounts.set(row.bookId, (localeCounts.get(row.bookId) ?? 0) + 1);
    }
    if (row.language === "ar") {
      arCounts.set(row.bookId, (arCounts.get(row.bookId) ?? 0) + 1);
    }
  }
  for (const row of topicBookRows) {
    if (!studyTopicCountByBook.has(row.bookId)) {
      studyTopicCountByBook.set(
        row.bookId,
        localeCounts.get(row.bookId) ?? arCounts.get(row.bookId) ?? 0
      );
    }
  }

  const treeOptions = flattenTreeForSelect(buildHierarchyTree(allNodes, allLinks));
  const selectedNode = allNodes.find((n) => n.slug === nodeSlug);
  const selectedScience = allSciences.find((s) => s.slug === scienceSlug);

  // Base conditions (without science filter, so "All (N)" shows accurate total)
  const baseConditions = [eq(books.isPublished, true)];

  if (selectedNode) {
    const descendantIds = getDescendantNodeIds(allNodes, selectedNode.id);
    let nodeBookIds = Array.from(
      new Set(
        allLinks
          .filter((l) => descendantIds.includes(l.nodeId))
          .map((l) => l.bookId)
      )
    );
    if (nodeBookIds.length === 0) nodeBookIds = [-1];
    baseConditions.push(inArray(books.id, nodeBookIds));
  }

  if (queryText) {
    const normalized = normalizeArabic(queryText);
    const pattern = `%${normalized}%`;
    const rawPattern = `%${queryText}%`;
    baseConditions.push(
      or(
        ilike(books.normalizedTitle, pattern),
        ilike(books.normalizedAuthor, pattern),
        ilike(books.title, rawPattern),
        ilike(books.author, rawPattern),
        ilike(books.description, rawPattern),
        sql`${books.translations}::text ILIKE ${rawPattern}`
      )!
    );
  }

  const rawMatchedAllSciences = await db.query.books.findMany({
    where: and(...baseConditions),
    orderBy: [desc(books.isFeatured), desc(books.createdAt)],
    with: {
      science: true,
      volumes: true,
      supplements: true,
      nodeBooks: true,
    },
  });

  let preScienceResults = rawMatchedAllSciences.map((b) => ({
    ...localizeBook(b, locale),
    science: b.science ? localizeScience(b.science, locale) : null,
    studyTopicsCount: studyTopicCountByBook.get(b.id) ?? 0,
  }));

  if (onlyPdf) {
    preScienceResults = preScienceResults.filter((b) =>
      b.volumes.some((v) => Boolean(v.pdfPath))
    );
  }
  if (onlyStudy) {
    preScienceResults = preScienceResults.filter(
      (b) => b.studyTopicsCount > 0
    );
  }

  const totalBeforeScience = preScienceResults.length;

  let results = selectedScience
    ? preScienceResults.filter((b) => b.scienceId === selectedScience.id)
    : preScienceResults;

  // Smart readiness sort: Study Mode ready -> PDF ready -> Featured -> rest
  results = [...results].sort((a, b) => {
    const aScore =
      (a.studyTopicsCount > 0 ? 4 : 0) +
      (a.volumes.some((v) => Boolean(v.pdfPath)) ? 2 : 0) +
      (a.isFeatured ? 1 : 0);
    const bScore =
      (b.studyTopicsCount > 0 ? 4 : 0) +
      (b.volumes.some((v) => Boolean(v.pdfPath)) ? 2 : 0) +
      (b.isFeatured ? 1 : 0);
    return bScore - aScore;
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5 overflow-x-clip">
      <h1 className="sr-only">{t.nav.search}</h1>
      <SearchControls
        initialQuery={queryText}
        nodeSlug={nodeSlug}
        scienceSlug={scienceSlug}
        onlyPdf={onlyPdf}
        onlyStudy={onlyStudy}
        treeOptions={treeOptions}
        sciences={allSciences.map((s) => ({
          id: s.id,
          slug: s.slug,
          name: s.name,
        }))}
        totalBeforeScience={totalBeforeScience}
      />

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] px-1">
          <span>
            {t.search.resultsCountLabel}{" "}
            <strong className="text-[var(--text-main)]">{results.length}</strong>{" "}
            {t.common.bookSingular}
          </span>
          {queryText && (
            <span>
              {t.search.searchForLabel} «{queryText}»
            </span>
          )}
        </div>

        {results.length === 0 ? (
          <div className="riwaq-card p-10 text-center space-y-2">
            <div className="text-base font-bold text-[var(--text-main)]">
              {t.search.noResultsTitle}
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              {t.search.noResultsDesc}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map((book) => {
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
    </div>
  );
}
