import Link from "next/link";
import { unstable_cache } from "next/cache";
import { asc, desc, eq } from "drizzle-orm";
import { BookOpen, GitBranch, GraduationCap, Search, Sparkles, Users } from "lucide-react";
import { db } from "@/db";
import {
  books,
  curriculumNodes,
  nodeBooks,
  scholars,
  sciences,
  studyTopics,
} from "@/db/schema";
import { getFileUrl } from "@/lib/files";
import { normalizeScholarRole, SCHOLAR_ROLE_LABELS } from "@/lib/scholars";
import { buildHierarchyTree, getNodeAncestors } from "@/lib/tree";
import { getServerLocale } from "@/lib/i18n-server";
import {
  getLocaleDir,
  localizeBook,
  localizeNode,
  localizeScience,
  MESSAGES,
} from "@/lib/i18n";
import { SectionHeader } from "@/components/section-header";
import { BookCard } from "@/components/book-card";
import { ContinueStudyingStrip } from "@/components/continue-studying-strip";
import { topicHasStudyText } from "@/lib/study-flags";

export const dynamic = "force-dynamic";

// Catalog data changes rarely; cache it for 60s so the home page doesn't hit
// the database on every visit. Admin edits show up within a minute.
const getHomeCatalog = unstable_cache(
  async () =>
    Promise.all([
      db
        .select()
        .from(curriculumNodes)
        .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
      db
        .select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId })
        .from(nodeBooks),
      db.query.sciences.findMany({
        orderBy: [asc(sciences.sortOrder)],
        with: { books: { columns: { id: true } } },
      }),
      db.query.books.findMany({
        where: eq(books.isPublished, true),
        orderBy: [desc(books.isFeatured), desc(books.createdAt)],
        with: {
          science: true,
          volumes: true,
          supplements: true,
          nodeBooks: true,
        },
      }),
      db
        .select({ bookId: studyTopics.bookId, language: studyTopics.language })
        .from(studyTopics)
        .where(topicHasStudyText),
      db
        .select()
        .from(scholars)
        .orderBy(desc(scholars.isFeatured), asc(scholars.sortOrder), asc(scholars.id))
        .limit(8),
    ]),
  ["home-catalog-v1"],
  { revalidate: 60, tags: ["catalog"] }
);

export default async function HomePage() {
  const [locale, [rawNodes, allLinks, rawSciences, rawBooks, topicRows, featuredScholars]] =
    await Promise.all([getServerLocale(), getHomeCatalog()]);

  const t = MESSAGES[locale];
  const isRtl = getLocaleDir(locale) === "rtl";
  const arrow = isRtl ? "←" : "→";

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

  const allNodes = rawNodes.map((n) => localizeNode(n, locale));
  const allSciences = rawSciences.map((s) => localizeScience(s, locale));
  const allBooks = rawBooks
    .map((b) => ({
      ...localizeBook(b, locale),
      science: b.science ? localizeScience(b.science, locale) : null,
      studyTopicsCount: studyCountByBook.get(b.id) ?? 0,
    }))
    .sort((a, b) => {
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

  const tree = buildHierarchyTree(allNodes, allLinks);
  const studyReadyBooks = allBooks
    .filter((b) => b.studyTopicsCount > 0)
    .map((b) => ({
      id: b.id,
      slug: b.slug,
      title: b.title,
      author: b.author,
      coverPath: b.coverPath,
      studyTopicsCount: b.studyTopicsCount,
    }));


  function getBookBadge(book: (typeof allBooks)[number]): string | null {
    const firstLink = book.nodeBooks[0];
    if (!firstLink) return null;
    const anc = getNodeAncestors(allNodes, firstLink.nodeId);
    if (anc.length >= 2) {
      return `${anc[anc.length - 2].name} • ${anc[anc.length - 1].name}`;
    }
    return anc[0]?.name ?? null;
  }

  const heroBook = allBooks[0] ?? null;
  const heroCover = heroBook ? getFileUrl(heroBook.coverPath) : null;
  const gridBooks = allBooks.slice(1, 7);
  // Only show curriculum roots that actually contain books.
  const stageRoots = tree.filter((root) => root.totalUniqueBookIds.length > 0);

  return (
    <div className="space-y-8">
      {/* Hero: title, one line, search, quick roots */}
      <section
        className="text-white max-sm:!mb-0"
        style={{ background: "linear-gradient(180deg, var(--navy) 0%, #0A1F3E 100%)" }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-4">
          <h1 className="text-2xl sm:text-4xl font-bold leading-tight">
            {t.home.heroTitlePrefix ? `${t.home.heroTitlePrefix} ` : ""}
            <span className="text-[#D4C08E]">{t.home.heroTitleBrand}</span>{" "}
            {t.home.heroTitleSuffix}
          </h1>
          <p className="hidden sm:block text-base text-[#C4D3E6] max-w-2xl">{t.home.heroDesc}</p>

          <form action="/search" method="GET" role="search">
            <div
              className="w-full max-w-xl rounded-2xl p-1.5 flex items-center gap-2 overflow-hidden"
              style={{ backgroundColor: "var(--gold-bar)" }}
            >
              <input
                type="search"
                name="q"
                aria-label={t.home.searchPlaceholder}
                placeholder={t.home.searchPlaceholder}
                className="block flex-1 min-w-0 appearance-none bg-transparent px-3 sm:px-4 py-2.5 text-base sm:text-sm text-white placeholder:text-white/85 focus:outline-none text-ellipsis"
              />
              <button
                type="submit"
                className="px-4 sm:px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer shrink-0 inline-flex items-center gap-1.5 hover:opacity-95"
                style={{ backgroundColor: "var(--navy)" }}
              >
                <Search className="w-4 h-4" aria-hidden />
                <span>{t.nav.searchBtn}</span>
              </button>
            </div>
          </form>

          {tree.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#A8BAD3]">{t.home.quickJump}</span>
              {tree.map((root) => (
                <Link
                  key={root.id}
                  href={`/tree/${root.slug}`}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-[#B5A073] text-white transition"
                >
                  {root.name}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* On phones the featured book sits flush under the hero (both are navy): see max-sm:!mb-0 above. */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Only shows when the student has saved progress */}
        <div className="max-sm:pt-6 empty:hidden">
          <ContinueStudyingStrip books={studyReadyBooks} />
        </div>

        {/* One featured book, big — like a lead story */}
        {heroBook && (
          <Link
            href={`/books/${heroBook.slug}`}
            className="sm:hidden relative block -mx-4 h-[460px] overflow-hidden text-white"
            style={{ backgroundColor: "var(--navy)" }}
          >
            {heroCover && (
              <img
                src={heroCover}
                alt=""
                aria-hidden
                className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-55"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(10,31,62,0.15) 0%, rgba(10,31,62,0.55) 45%, rgba(10,31,62,0.96) 100%)",
              }}
            />
            <div className="relative h-full flex flex-col items-center justify-end gap-3 px-6 pb-7 text-center">
              {heroCover ? (
                <img
                  src={heroCover}
                  alt=""
                  className="w-32 h-46 object-cover rounded-2xl shadow-2xl border border-white/15 mb-2"
                />
              ) : (
                <BookOpen className="w-12 h-12 text-[#D2BE8F] mb-2" aria-hidden />
              )}
              <div className="text-xs text-[#DFD0A8]">
                {[heroBook.science?.name, getBookBadge(heroBook)].filter(Boolean).join(" · ")}
              </div>
              <h2 className="text-2xl font-bold leading-snug">{heroBook.title}</h2>
              <p className="text-sm text-[#C4D3E6]">{heroBook.author}</p>
              <span
                className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold"
                style={{ backgroundColor: "var(--gold)" }}
              >
                <GraduationCap className="w-4 h-4" aria-hidden />
                <span>
                  {heroBook.studyTopicsCount > 0 ? t.home.startStudyCta : t.common.browse} {arrow}
                </span>
              </span>
            </div>
          </Link>
        )}

        {heroBook && (
          <Link
            href={`/books/${heroBook.slug}`}
            className="group hidden sm:flex riwaq-card p-6 flex-row items-start gap-6 hover:border-[var(--gold)] transition"
          >
            {heroCover ? (
              <img
                src={heroCover}
                alt=""
                className="w-24 h-34 sm:w-36 sm:h-52 object-cover rounded-2xl border border-[var(--border-soft)] shrink-0 shadow-sm"
              />
            ) : (
              <div
                className="w-24 h-34 sm:w-36 sm:h-52 rounded-2xl flex items-center justify-center shrink-0"
                style={{ background: "linear-gradient(160deg, var(--navy) 0%, #143360 100%)" }}
              >
                <BookOpen className="w-8 h-8 text-[#D2BE8F]" aria-hidden />
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-2 sm:space-y-3">
              <div className="text-xs text-[var(--gold-dark)]">
                {[heroBook.science?.name, getBookBadge(heroBook)].filter(Boolean).join(" · ")}
              </div>
              <h2 className="text-xl sm:text-3xl font-bold text-[var(--text-main)] leading-snug group-hover:text-[var(--gold-dark)] transition">
                {heroBook.title}
              </h2>
              <p className="text-sm text-[var(--text-muted)]">{heroBook.author}</p>
              {heroBook.description && (
                <p className="hidden sm:block text-sm text-[var(--text-muted)] leading-relaxed line-clamp-3 max-w-2xl">
                  {heroBook.description}
                </p>
              )}
              <span
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white"
                style={{ backgroundColor: "var(--navy)" }}
              >
                <GraduationCap className="w-4 h-4 text-[#DFD0A8]" aria-hidden />
                <span>
                  {heroBook.studyTopicsCount > 0 ? t.home.startStudyCta : t.common.browse} {arrow}
                </span>
              </span>
            </div>
          </Link>
        )}

        {/* Curriculum stages as simple lists */}
        {stageRoots.length > 0 && (
          <section className="riwaq-card p-4 sm:p-6 space-y-4">
            <SectionHeader
              title={t.home.treeTitle}
              href="/tree"
              actionLabel={t.home.fullTree}
              icon={<GitBranch className="w-4 h-4" />}
            />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-5">
              {stageRoots.map((root) => (
                <div key={root.id} className="space-y-1">
                  <Link
                    href={`/tree/${root.slug}`}
                    className="block text-sm font-bold text-[var(--text-main)] hover:text-[var(--gold-dark)] transition pb-1"
                  >
                    {root.name}
                  </Link>
                  <ul className="divide-y divide-[var(--border-soft)]">
                    {root.children.map((level) => (
                      <li key={level.id}>
                        <Link
                          href={`/tree/${level.slug}`}
                          className="group flex items-center justify-between gap-3 py-2.5 text-sm"
                        >
                          <span className="text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition truncate">
                            {level.name}
                          </span>
                          <span
                            className="shrink-0 px-2.5 py-0.5 rounded-full text-[11px] text-[var(--gold-dark)]"
                            style={{ backgroundColor: "var(--gold-soft)" }}
                          >
                            {level.totalUniqueBookIds.length} {t.common.bookSingular}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Books */}
        {gridBooks.length > 0 && (
          <section className="space-y-4">
            <SectionHeader
              title={t.home.featuredTitle}
              href="/search"
              actionLabel={t.home.allBooks}
              icon={<BookOpen className="w-4 h-4" />}
            />
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-4 px-4 pb-2 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:gap-4 sm:overflow-visible">
              {gridBooks.map((book) => (
                <div key={book.id} className="shrink-0 w-[82%] snap-start sm:w-auto [&>a]:h-full">
                  <BookCard book={{ ...book, primaryBadge: getBookBadge(book) }} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Sciences as chips */}
        <section className="riwaq-card p-4 sm:p-6 space-y-4">
          <SectionHeader
            title={t.home.sciencesTitle}
            href="/sciences"
            icon={<Sparkles className="w-4 h-4" />}
          />
          <div className="flex flex-wrap gap-2">
            {allSciences.map((sc) => (
              <Link
                key={sc.id}
                href={`/sciences/${sc.slug}`}
                className="riwaq-pill rounded-full ps-3.5 pe-2 py-1.5 text-sm inline-flex items-center gap-2 text-[var(--text-main)] hover:border-[var(--gold)] hover:text-[var(--gold-dark)] transition"
              >
                <span>{sc.name}</span>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {sc.books.length}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Scholars: one scrollable row */}
        {featuredScholars.length > 0 && (
          <section className="space-y-4 pb-2">
            <SectionHeader
              title="المؤلفون والأساتذة"
              href="/scholars"
              icon={<Users className="w-4 h-4" />}
            />
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
              {featuredScholars.map((sc) => {
                const avatar = getFileUrl(sc.avatarPath);
                const role = normalizeScholarRole(sc.role);
                const initials = sc.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join("");
                return (
                  <Link
                    key={sc.id}
                    href={`/scholars/${sc.slug}`}
                    className="group shrink-0 snap-start w-56 riwaq-pill rounded-2xl p-3 flex items-center gap-3 hover:border-[var(--gold)] transition"
                  >
                    {avatar ? (
                      <img
                        src={avatar}
                        alt=""
                        loading="lazy"
                        className="w-10 h-10 rounded-xl object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-classical text-sm font-bold text-[#F0D9A3]"
                        style={{ backgroundColor: "var(--navy)" }}
                        aria-hidden
                      >
                        {initials}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block text-xs font-bold leading-snug text-[var(--text-main)] group-hover:text-[var(--gold-dark)] line-clamp-2">
                        {sc.name}
                      </span>
                      <span className="block text-[11px] text-[var(--text-muted)] truncate">
                        {sc.hawza || sc.title || SCHOLAR_ROLE_LABELS[role]}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
