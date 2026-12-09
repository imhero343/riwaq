import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { Filter, Search as SearchIcon, X } from "lucide-react";
import { db } from "@/db";
import { books, curriculumNodes, nodeBooks, sciences } from "@/db/schema";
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
  }>;
}) {
  const sp = await searchParams;
  const queryText = (sp.q ?? "").trim();
  const nodeSlug = (sp.node ?? "").trim();
  const scienceSlug = (sp.science ?? "").trim();
  const onlyPdf = sp.pdf === "1";

  const [locale, rawNodes, allLinks, rawSciences] = await Promise.all([
    getServerLocale(),
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId }).from(nodeBooks),
    db.select().from(sciences).orderBy(asc(sciences.sortOrder)),
  ]);

  const t = MESSAGES[locale];
  const allNodes = rawNodes.map((n) => localizeNode(n, locale));
  const allSciences = rawSciences.map((s) => localizeScience(s, locale));

  const treeOptions = flattenTreeForSelect(buildHierarchyTree(allNodes, allLinks));
  const selectedNode = allNodes.find((n) => n.slug === nodeSlug);
  const selectedScience = allSciences.find((s) => s.slug === scienceSlug);

  const conditions = [eq(books.isPublished, true)];
  if (selectedScience) conditions.push(eq(books.scienceId, selectedScience.id));

  let nodeBookIdFilter: number[] | null = null;
  if (selectedNode) {
    const descendantIds = getDescendantNodeIds(allNodes, selectedNode.id);
    nodeBookIdFilter = Array.from(
      new Set(
        allLinks
          .filter((l) => descendantIds.includes(l.nodeId))
          .map((l) => l.bookId)
      )
    );
    if (nodeBookIdFilter.length === 0) {
      nodeBookIdFilter = [-1];
    }
    conditions.push(inArray(books.id, nodeBookIdFilter));
  }

  if (queryText) {
    const normalized = normalizeArabic(queryText);
    const pattern = `%${normalized}%`;
    const rawPattern = `%${queryText}%`;
    conditions.push(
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

  const rawResults = await db.query.books.findMany({
    where: and(...conditions),
    orderBy: [desc(books.isFeatured), desc(books.createdAt)],
    with: {
      science: true,
      volumes: true,
      supplements: true,
      nodeBooks: true,
    },
  });

  let results = rawResults.map((b) => ({
    ...localizeBook(b, locale),
    science: b.science ? localizeScience(b.science, locale) : null,
  }));

  if (onlyPdf) {
    results = results.filter((b) => b.volumes.some((v) => Boolean(v.pdfPath)));
  }

  const hasFilters = Boolean(queryText || nodeSlug || scienceSlug || onlyPdf);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 overflow-x-clip">
      <form action="/search" method="GET" className="space-y-4">
        <div
          className="w-full rounded-3xl p-1.5 sm:p-2 flex items-center gap-1.5 sm:gap-2 shadow-sm overflow-hidden"
          style={{ backgroundColor: "var(--gold-bar)" }}
        >
          <input
            type="search"
            name="q"
            defaultValue={queryText}
            placeholder={t.search.placeholder}
            className="block flex-1 min-w-0 w-full appearance-none bg-transparent px-3 sm:px-4 py-2.5 sm:py-3 text-base leading-normal text-start text-white placeholder:text-white/85 focus:outline-none text-ellipsis"
          />
          <button
            type="submit"
            aria-label={t.search.executeSearch}
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:bg-black/15 transition shrink-0"
          >
            <SearchIcon className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        <div className="riwaq-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className="riwaq-pill px-5 py-1.5 rounded-2xl text-sm font-bold"
              style={{ color: "var(--gold-dark)" }}
            >
              {t.search.filterBadge}
            </span>
            <div className="flex items-center gap-2">
              {hasFilters && (
                <Link
                  href="/search"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs riwaq-pill text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{t.search.clearFilters}</span>
                </Link>
              )}
              <div className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center text-[var(--gold)]">
                <Filter className="w-4 h-4" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              name="node"
              defaultValue={nodeSlug}
              className="w-full min-w-0 riwaq-pill rounded-2xl px-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            >
              <option value="">{t.search.allNodesOption}</option>
              {treeOptions.map((opt) => (
                <option key={opt.id} value={opt.slug}>
                  {opt.indentedLabel}
                </option>
              ))}
            </select>

            <select
              name="science"
              defaultValue={scienceSlug}
              className="w-full min-w-0 riwaq-pill rounded-2xl px-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            >
              <option value="">{t.search.allSciencesOption}</option>
              {allSciences.map((sc) => (
                <option key={sc.id} value={sc.slug}>
                  {sc.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2 min-w-0">
              <label className="flex-1 min-w-0 riwaq-pill rounded-2xl px-4 py-3 text-xs font-medium text-[var(--text-main)] flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  name="pdf"
                  value="1"
                  defaultChecked={onlyPdf}
                  className="accent-[#B5A073] w-4 h-4"
                />
                <span>{t.search.onlyPdf}</span>
              </label>
              <button
                type="submit"
                className="px-5 py-3 rounded-2xl text-sm font-semibold text-white cursor-pointer hover:opacity-95 transition shrink-0"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {t.search.apply}
              </button>
            </div>
          </div>
        </div>
      </form>

      <div className="riwaq-pill rounded-2xl px-3 py-2.5 flex items-center gap-2 overflow-x-auto">
        <Link
          href={`/search${queryText ? `?q=${encodeURIComponent(queryText)}` : ""}`}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
            !scienceSlug
              ? "bg-[var(--gold)] text-white"
              : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          {t.common.all} ({results.length})
        </Link>
        {allSciences.map((sc) => {
          const active = sc.slug === scienceSlug;
          const params = new URLSearchParams();
          if (queryText) params.set("q", queryText);
          if (nodeSlug) params.set("node", nodeSlug);
          if (onlyPdf) params.set("pdf", "1");
          params.set("science", sc.slug);
          return (
            <Link
              key={sc.id}
              href={`/search?${params.toString()}`}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-medium shrink-0 transition ${
                active
                  ? "bg-[var(--gold)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              {sc.name}
            </Link>
          );
        })}
      </div>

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
