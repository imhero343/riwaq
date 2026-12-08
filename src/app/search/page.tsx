import Link from "next/link";
import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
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
import { BookCard } from "@/components/book-card";

export const dynamic = "force-dynamic";
export const metadata = { title: "البحث والتصفية" };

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

  const [allNodes, allLinks, allSciences] = await Promise.all([
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId }).from(nodeBooks),
    db.select().from(sciences).orderBy(asc(sciences.sortOrder)),
  ]);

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
      nodeBookIdFilter = [-1]; // guarantees empty result cleanly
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
        ilike(books.description, rawPattern)
      )!
    );
  }

  let results = await db.query.books.findMany({
    where: and(...conditions),
    orderBy: [desc(books.isFeatured), desc(books.createdAt)],
    with: {
      science: true,
      volumes: true,
      supplements: true,
      nodeBooks: true,
    },
  });

  if (onlyPdf) {
    results = results.filter((b) => b.volumes.some((v) => Boolean(v.pdfPath)));
  }

  const hasFilters = Boolean(queryText || nodeSlug || scienceSlug || onlyPdf);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <form action="/search" method="GET" className="space-y-4">
        <div
          className="rounded-3xl p-2 flex items-center gap-2 shadow-sm"
          style={{ backgroundColor: "var(--gold-bar)" }}
        >
          <input
            type="search"
            name="q"
            defaultValue={queryText}
            placeholder="بحث في الكتب والمؤلفين (متجاهل للتشكيل والهمزات)..."
            className="flex-1 bg-transparent px-4 py-3 text-base text-white placeholder:text-white/85 focus:outline-none"
          />
          <button
            type="submit"
            aria-label="تنفيذ البحث"
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:bg-black/15 transition shrink-0"
          >
            <SearchIcon className="w-6 h-6" />
          </button>
        </div>

        <div className="riwaq-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span
              className="riwaq-pill px-5 py-1.5 rounded-2xl text-sm font-bold"
              style={{ color: "var(--gold-dark)" }}
            >
              تصفية
            </span>
            <div className="flex items-center gap-2">
              {hasFilters && (
                <Link
                  href="/search"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs riwaq-pill text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>مسح الفلاتر</span>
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
              className="riwaq-pill rounded-2xl px-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            >
              <option value="">جميع الحوزات والمراحل</option>
              {treeOptions.map((opt) => (
                <option key={opt.id} value={opt.slug}>
                  {opt.indentedLabel}
                </option>
              ))}
            </select>

            <select
              name="science"
              defaultValue={scienceSlug}
              className="riwaq-pill rounded-2xl px-4 py-3 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            >
              <option value="">جميع العلوم والتخصصات</option>
              {allSciences.map((sc) => (
                <option key={sc.id} value={sc.slug}>
                  {sc.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <label className="flex-1 riwaq-pill rounded-2xl px-4 py-3 text-xs font-medium text-[var(--text-main)] flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  name="pdf"
                  value="1"
                  defaultChecked={onlyPdf}
                  className="accent-[#B5A073] w-4 h-4"
                />
                <span>يتوفر PDF فقط</span>
              </label>
              <button
                type="submit"
                className="px-5 py-3 rounded-2xl text-sm font-semibold text-white cursor-pointer hover:opacity-95 transition shrink-0"
                style={{ backgroundColor: "var(--navy)" }}
              >
                تطبيق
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
          الكل ({results.length})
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
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
          <span>
            عدد النتائج: <strong className="text-[var(--text-main)]">{results.length}</strong> كتاب
          </span>
          {queryText && <span>نتائج البحث عن: «{queryText}»</span>}
        </div>

        {results.length === 0 ? (
          <div className="riwaq-card p-10 text-center space-y-2">
            <div className="text-base font-bold text-[var(--text-main)]">
              لم نعثر على نتائج مطابقة
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              جرّب البحث بكلمة أقصر أو إزالة بعض الفلاتر.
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
