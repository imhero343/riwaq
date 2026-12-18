import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, inArray } from "drizzle-orm";
import { ArrowLeft, ArrowRight, GitBranch } from "lucide-react";
import { db } from "@/db";
import { books, curriculumNodes, nodeBooks, studyTopics } from "@/db/schema";
import {
  buildHierarchyTree,
  getDescendantNodeIds,
  getNodeAncestors,
  type TreeNodeWithMeta,
} from "@/lib/tree";
import { getServerLocale } from "@/lib/i18n-server";
import {
  getLocaleDir,
  localizeBook,
  localizeNode,
  localizeScience,
  MESSAGES,
} from "@/lib/i18n";
import { BookCard } from "@/components/book-card";
import { topicHasStudyText } from "@/lib/study-flags";

export const dynamic = "force-dynamic";

function findInTree(
  nodes: TreeNodeWithMeta[],
  id: number
): TreeNodeWithMeta | null {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = findInTree(n.children, id);
    if (found) return found;
  }
  return null;
}

export default async function TreeNodeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  const [locale, rawNodes, allLinks] = await Promise.all([
    getServerLocale(),
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db
      .select({
        id: nodeBooks.id,
        nodeId: nodeBooks.nodeId,
        bookId: nodeBooks.bookId,
        term: nodeBooks.term,
        sortOrder: nodeBooks.sortOrder,
      })
      .from(nodeBooks)
      .orderBy(asc(nodeBooks.sortOrder), asc(nodeBooks.id)),
  ]);

  const t = MESSAGES[locale];
  const isRtl = getLocaleDir(locale) === "rtl";
  const arrow = isRtl ? "←" : "→";

  const allNodes = rawNodes.map((n) => localizeNode(n, locale));
  const currentNode = allNodes.find((n) => n.slug === decodedSlug);
  if (!currentNode) notFound();

  const fullTree = buildHierarchyTree(allNodes, allLinks);
  const treeNode = findInTree(fullTree, currentNode.id);
  const ancestors = getNodeAncestors(allNodes, currentNode.id);
  const descendantIds = getDescendantNodeIds(allNodes, currentNode.id);

  const relevantBookIds = Array.from(
    new Set(
      allLinks
        .filter((l) => descendantIds.includes(l.nodeId))
        .map((l) => l.bookId)
    )
  );

  const [fetchedBooks, topicRows] =
    relevantBookIds.length > 0
      ? await Promise.all([
          db.query.books.findMany({
            where: inArray(books.id, relevantBookIds),
            with: {
              science: true,
              volumes: true,
              supplements: true,
            },
          }),
          db
            .select({
              bookId: studyTopics.bookId,
              language: studyTopics.language,
            })
            .from(studyTopics)
            .where(and(inArray(studyTopics.bookId, relevantBookIds), topicHasStudyText)),
        ])
      : [[], []];

  const studyCountByBook = new Map<number, number>();
  const localeCounts = new Map<number, number>();
  const arCounts = new Map<number, number>();
  for (const r of topicRows) {
    if (r.language === locale) {
      localeCounts.set(r.bookId, (localeCounts.get(r.bookId) ?? 0) + 1);
    }
    if (r.language === "ar") {
      arCounts.set(r.bookId, (arCounts.get(r.bookId) ?? 0) + 1);
    }
  }
  for (const r of topicRows) {
    if (!studyCountByBook.has(r.bookId)) {
      studyCountByBook.set(
        r.bookId,
        localeCounts.get(r.bookId) ?? arCounts.get(r.bookId) ?? 0
      );
    }
  }

  const publishedBookMap = new Map(
    fetchedBooks
      .filter((b) => b.isPublished)
      .map((b) => [
        b.id,
        {
          ...localizeBook(b, locale),
          science: b.science ? localizeScience(b.science, locale) : null,
          studyTopicsCount: studyCountByBook.get(b.id) ?? 0,
        },
      ])
  );

  const directBooks = allLinks
    .filter((l) => l.nodeId === currentNode.id)
    .map((l) => publishedBookMap.get(l.bookId))
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const directChildren = treeNode?.children ?? [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Breadcrumb Trail */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          href="/tree"
          className="inline-flex items-center gap-1 hover:text-[var(--gold-dark)]"
        >
          {isRtl ? (
            <ArrowRight className="w-3.5 h-3.5" />
          ) : (
            <ArrowLeft className="w-3.5 h-3.5" />
          )}
          <span>{t.tree.breadcrumbRoot}</span>
        </Link>
        {ancestors.slice(0, -1).map((anc) => (
          <span key={anc.id} className="inline-flex items-center gap-2">
            <span>/</span>
            <Link
              href={`/tree/${anc.slug}`}
              className="hover:text-[var(--gold-dark)]"
            >
              {anc.name}
            </Link>
          </span>
        ))}
      </div>

      {/* Node Header Card */}
      <section className="riwaq-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="px-3.5 py-1 rounded-full text-xs font-semibold text-white"
            style={{ backgroundColor: "var(--gold)" }}
          >
            {currentNode.nodeType}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {relevantBookIds.length} {t.common.booksAccusative}
            {directChildren.length > 0 &&
              ` • ${directChildren.length} ${t.common.branchesWord}`}
          </span>
        </div>

        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl riwaq-pill flex items-center justify-center text-[var(--gold)] shrink-0">
            <GitBranch className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-main)]">
              {currentNode.name}
            </h1>
            {currentNode.description && (
              <p className="text-sm text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-3xl">
                {currentNode.description}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Direct Sub-Nodes Grid */}
      {directChildren.length > 0 && (
        <section className="riwaq-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span
              className="riwaq-pill px-4 py-1.5 rounded-2xl text-sm font-bold"
              style={{ color: "var(--gold-dark)" }}
            >
              {t.tree.subNodesTitle} ({directChildren.length})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {directChildren.map((child, idx) => (
              <Link
                key={child.id}
                href={`/tree/${child.slug}`}
                className="group riwaq-pill rounded-2xl p-4 flex flex-col justify-between gap-3 hover:border-[var(--gold)] transition"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: "var(--gold-dot)" }}
                      />
                      <span className="font-bold text-base text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition">
                        {child.name}
                      </span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)]">
                      {child.nodeType}
                    </span>
                  </div>
                  {child.description && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                      {child.description}
                    </p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[var(--border-soft)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>
                    {child.children.length > 0
                      ? `${child.children.length} ${t.common.branchesWord} • `
                      : ""}
                    {child.totalUniqueBookIds.length} {t.common.booksWord}
                  </span>
                  <span className="text-[var(--gold-dark)] font-semibold">
                    {String(idx + 1).padStart(2, "0")} {arrow}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Direct Books assigned to this Node */}
      {directBooks.length > 0 && (
        <section className="space-y-4">
          <div className="px-1 flex items-center justify-between">
            <h2 className="font-bold text-base text-[var(--text-main)]">
              {t.tree.directBooksTitle} «{currentNode.name}» ({directBooks.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {directBooks.map((book) => (
              <BookCard
                key={book.id}
                book={{ ...book, primaryBadge: currentNode.name }}
              />
            ))}
          </div>
        </section>
      )}

      {/* Grouped Books from Child Stages */}
      {directChildren.length > 0 &&
        directChildren.map((child) => {
          const childDescIds = getDescendantNodeIds(allNodes, child.id);
          const childBookIds = Array.from(
            new Set(
              allLinks
                .filter((l) => childDescIds.includes(l.nodeId))
                .map((l) => l.bookId)
            )
          );
          const childBooks = childBookIds
            .map((bid) => publishedBookMap.get(bid))
            .filter((b): b is NonNullable<typeof b> => Boolean(b));

          if (childBooks.length === 0) return null;

          return (
            <section key={child.id} className="riwaq-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={`/tree/${child.slug}`}
                  className="riwaq-pill px-4 py-1.5 rounded-2xl text-sm font-bold hover:border-[var(--gold)] transition"
                  style={{ color: "var(--gold-dark)" }}
                >
                  {child.name} ({childBooks.length})
                </Link>
                <Link
                  href={`/tree/${child.slug}`}
                  className="text-xs font-semibold text-[var(--gold-dark)] hover:underline"
                >
                  {t.common.open} {child.nodeType} {arrow}
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {childBooks.map((book) => (
                  <BookCard
                    key={`${child.id}-${book.id}`}
                    book={{ ...book, primaryBadge: child.name }}
                  />
                ))}
              </div>
            </section>
          );
        })}

      {directChildren.length === 0 && directBooks.length === 0 && (
        <div className="riwaq-card p-10 text-center text-sm text-[var(--text-muted)]">
          {t.tree.emptyNodeBefore} «{currentNode.name}» {t.tree.emptyNodeAfter}{" "}
          <Link href="/admin/tree" className="text-[var(--gold-dark)] underline">
            {t.nav.treeBuilder}
          </Link>
          .
        </div>
      )}
    </div>
  );
}
