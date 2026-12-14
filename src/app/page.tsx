import Link from "next/link";
import { unstable_cache } from "next/cache";
import { asc, desc, eq } from "drizzle-orm";
import { BookOpen, GitBranch, Search, Sparkles, Users } from "lucide-react";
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
        .from(studyTopics),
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
  const featuredBooks = allBooks.slice(0, 6);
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

  const totalPdfs = allBooks.reduce(
    (acc, b) => acc + b.volumes.filter((v) => Boolean(v.pdfPath)).length,
    0
  );

  function getBookBadge(book: (typeof allBooks)[number]): string | null {
    const firstLink = book.nodeBooks[0];
    if (!firstLink) return null;
    const anc = getNodeAncestors(allNodes, firstLink.nodeId);
    if (anc.length >= 2) {
      return `${anc[anc.length - 2].name} • ${anc[anc.length - 1].name}`;
    }
    return anc[0]?.name ?? null;
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Compact, Student-Focused Royal Navy Hero Banner */}
      <section
        className="relative overflow-hidden text-white"
        style={{
          background:
            "linear-gradient(180deg, var(--navy) 0%, #0E2952 68%, #0A1F3E 100%)",
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 30%, #B5A073 0%, transparent 45%), radial-gradient(circle at 85% 75%, #B5A073 0%, transparent 40%)",
          }}
        />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-12 space-y-5 sm:space-y-7">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8">
            <div className="space-y-3 sm:space-y-4 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-[#DFD0A8] border border-white/10">
                <span className="w-2 h-2 rounded-full bg-[#B5A073]" />
                <span>{t.home.badge}</span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-tight">
                {t.home.heroTitlePrefix ? `${t.home.heroTitlePrefix} ` : ""}
                <span className="text-[#D4C08E]">{t.home.heroTitleBrand}</span>{" "}
                {t.home.heroTitleSuffix}
              </h1>

              <p className="text-xs sm:text-base text-[#C4D3E6] leading-relaxed">
                {t.home.heroDesc}
              </p>

              <form action="/search" method="GET" className="pt-1">
                <div
                  className="w-full rounded-2xl p-1.5 flex items-center gap-1.5 sm:gap-2 shadow-lg max-w-xl overflow-hidden"
                  style={{ backgroundColor: "var(--gold-bar)" }}
                >
                  <input
                    type="search"
                    name="q"
                    placeholder={t.home.searchPlaceholder}
                    className="block flex-1 min-w-0 w-full appearance-none bg-transparent px-3 sm:px-4 py-2.5 text-base sm:text-sm leading-normal text-start text-white placeholder:text-white/85 focus:outline-none text-ellipsis"
                  />
                  <button
                    type="submit"
                    className="px-4 sm:px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition cursor-pointer shrink-0 inline-flex items-center gap-1.5 hover:opacity-95"
                    style={{ backgroundColor: "var(--navy)" }}
                  >
                    <Search className="w-4 h-4" />
                    <span>{t.nav.searchBtn}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Stats Card (Desktop only — keeps mobile hero crisp and above the fold) */}
            <div className="hidden lg:grid grid-cols-2 gap-4 w-80 shrink-0">
              {[
                { label: t.home.statBooks, value: allBooks.length },
                { label: t.home.statNodes, value: allNodes.length },
                { label: t.home.statSciences, value: allSciences.length },
                { label: t.home.statRoots, value: tree.length },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl p-4 bg-white/8 border border-white/10 backdrop-blur-xs"
                >
                  <div className="text-3xl font-bold text-[#DFD0A8]">
                    {stat.value}
                  </div>
                  <div className="text-xs text-[#C4D3E6] mt-1">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Tree Roots Bar */}
          {tree.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
              <span className="text-xs text-[#A8BAD3] me-1">{t.home.quickJump}</span>
              {tree.map((root) => (
                <Link
                  key={root.id}
                  href={`/tree/${root.slug}`}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/10 hover:bg-[#B5A073] text-white transition"
                >
                  {root.name}
                </Link>
              ))}
              {totalPdfs > 0 && (
                <span className="hidden sm:inline ms-auto text-xs text-[#DFD0A8]">
                  {locale === "ar"
                    ? `${totalPdfs} ${
                        totalPdfs % 100 >= 3 && totalPdfs % 100 <= 10
                          ? "ملفات PDF جاهزة"
                          : "ملفاً PDF جاهزاً"
                      } للقراءة الفورية`
                    : `${totalPdfs} ${t.home.pdfsReady}`}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        {/* Personalized Resume Strip (only appears when student has saved local progress) */}
        <ContinueStudyingStrip books={studyReadyBooks} />

        {/* 1. Featured & Ready Textbooks FIRST so students start studying immediately */}
        <section className="riwaq-card p-4 sm:p-6 space-y-5">
          <SectionHeader
            title={t.home.featuredTitle}
            subtitle={t.home.featuredSubtitle}
            href="/search"
            actionLabel={t.home.allBooks}
            icon={<Sparkles className="w-5 h-5" />}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featuredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={{ ...book, primaryBadge: getBookBadge(book) }}
              />
            ))}
          </div>
        </section>

        {/* 2. Dynamic Hawza Tree Section */}
        <section className="riwaq-card p-4 sm:p-6 space-y-5">
          <SectionHeader
            title={t.home.treeTitle}
            subtitle={t.home.treeSubtitle}
            href="/tree"
            actionLabel={t.home.fullTree}
            icon={<GitBranch className="w-5 h-5" />}
          />

          {tree.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--border-soft)] p-8 text-center text-sm text-[var(--text-muted)]">
              {t.tree.emptyTitle}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tree.map((root) => (
                <div
                  key={root.id}
                  className="riwaq-pill rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-3.5 py-1 rounded-full text-xs font-medium text-white"
                        style={{ backgroundColor: "var(--navy)" }}
                      >
                        {root.nodeType}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        {root.totalUniqueBookIds.length} {t.common.booksAccusative}
                      </span>
                    </div>

                    <div>
                      <Link
                        href={`/tree/${root.slug}`}
                        className="text-lg font-bold text-[var(--text-main)] hover:text-[var(--gold-dark)] transition"
                      >
                        {root.name}
                      </Link>
                      {root.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                          {root.description}
                        </p>
                      )}
                    </div>

                    {root.children.length > 0 && (
                      <div className="space-y-2 pt-1">
                        {root.children.map((level) => (
                          <Link
                            key={level.id}
                            href={`/tree/${level.slug}`}
                            className="group rounded-2xl px-4 py-2.5 riwaq-pill-soft flex items-center justify-between gap-2 hover:border-[var(--gold)] transition"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: "var(--gold-dot)" }}
                              />
                              <span className="text-sm font-semibold text-[var(--text-main)] group-hover:text-[var(--gold-dark)] truncate">
                                {level.name}
                              </span>
                              {level.children.length > 0 && (
                                <span className="text-xs text-[var(--text-muted)] shrink-0">
                                  ({level.children.length} {t.common.stagesWord})
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-medium text-[var(--gold-dark)] shrink-0">
                              {level.totalUniqueBookIds.length} {t.common.bookSingular}{" "}
                              {arrow}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--border-soft)] flex items-center justify-between text-xs">
                    <Link
                      href={`/tree/${root.slug}`}
                      className="font-semibold text-[var(--gold-dark)] hover:underline"
                    >
                      {t.home.exploreFullPrefix} {root.name} {arrow}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Sciences Grid */}
        <section className="riwaq-card p-4 sm:p-6 space-y-5">
          <SectionHeader
            title={t.home.sciencesTitle}
            subtitle={t.home.sciencesSubtitle}
            href="/sciences"
            icon={<BookOpen className="w-5 h-5" />}
          />

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {allSciences.map((sc) => (
              <Link
                key={sc.id}
                href={`/sciences/${sc.slug}`}
                className="group riwaq-pill rounded-full px-4 py-3 flex items-center justify-between gap-2 hover:border-[var(--gold)] transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: "var(--gold-dot)" }}
                  />
                  <span className="text-sm font-medium truncate text-[var(--text-main)] group-hover:text-[var(--gold-dark)] transition">
                    {sc.name}
                  </span>
                </div>
                <span className="text-xs text-[var(--text-muted)] shrink-0">
                  {sc.books.length}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 4. Featured Scholars (Authors & Teachers) */}
        {featuredScholars.length > 0 && (
          <section className="riwaq-card p-4 sm:p-6 space-y-5">
            <SectionHeader
              title="المؤلفون والأساتذة"
              subtitle="أعلام المتون الحوزوية وأساتذة التدريس المرئي في المنصة"
              href="/scholars"
              icon={<Users className="w-5 h-5" />}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                    className="group riwaq-pill rounded-2xl p-3.5 flex items-center gap-3 hover:border-[var(--gold)] transition"
                  >
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={sc.name}
                        className="w-11 h-11 rounded-xl object-cover border border-[var(--border-soft)] shrink-0"
                      />
                    ) : (
                      <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 font-classical text-sm font-bold text-[#F0D9A3]"
                        style={{ backgroundColor: "var(--navy)" }}
                      >
                        {initials}
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-xs font-bold text-[var(--text-main)] group-hover:text-[var(--gold-dark)] truncate">
                        {sc.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {sc.hawza || sc.title || SCHOLAR_ROLE_LABELS[role]}
                      </div>
                    </div>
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
