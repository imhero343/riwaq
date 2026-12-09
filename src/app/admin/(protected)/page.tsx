import Link from "next/link";
import { desc } from "drizzle-orm";
import {
  BookOpen,
  FileText,
  GitBranch,
  Layers,
  Plus,
  Sparkles,
} from "lucide-react";
import { db } from "@/db";
import {
  books,
  bookVolumes,
  curriculumNodes,
  sciences,
  supplements,
} from "@/db/schema";
import { getServerLocale } from "@/lib/i18n-server";
import {
  getLocaleDir,
  localizeBook,
  localizeNode,
  localizeScience,
  MESSAGES,
} from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const [locale, allBooks, allVolumes, allSupps, allNodes, allSciences] =
    await Promise.all([
      getServerLocale(),
      db.query.books.findMany({
        orderBy: [desc(books.createdAt)],
        with: {
          science: true,
          volumes: true,
          nodeBooks: { with: { node: true } },
        },
      }),
      db.select().from(bookVolumes),
      db.select().from(supplements),
      db.select().from(curriculumNodes),
      db.select().from(sciences),
    ]);

  const t = MESSAGES[locale];
  const isRtl = getLocaleDir(locale) === "rtl";
  const arrow = isRtl ? "←" : "→";

  const pdfCount = allVolumes.filter((v) => Boolean(v.pdfPath)).length;
  const rootCount = allNodes.filter((n) => n.parentId === null).length;

  const stats = [
    { label: t.admin.statTreeNodes, value: allNodes.length, icon: GitBranch, href: "/admin/tree" },
    { label: t.admin.statRoots, value: rootCount, icon: Layers, href: "/admin/tree" },
    { label: t.admin.statBooks, value: allBooks.length, icon: BookOpen, href: "/admin/books" },
    { label: t.admin.statPdfs, value: pdfCount, icon: FileText, href: "/admin/books" },
    {
      label: t.admin.statSciencesSupps,
      value: `${allSciences.length} / ${allSupps.length}`,
      icon: Sparkles,
      href: "/admin/taxonomy",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="riwaq-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-main)]">
            {t.admin.dashboardTitle}
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {t.admin.dashboardDesc}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            href="/admin/tree"
            className="px-4 py-2.5 rounded-2xl text-sm font-semibold text-white inline-flex items-center gap-2 hover:opacity-95"
            style={{ backgroundColor: "var(--navy)" }}
          >
            <GitBranch className="w-4 h-4 text-[#DFD0A8]" />
            <span>{t.admin.treeBuilderBtn}</span>
          </Link>
          <Link
            href="/admin/books/new"
            className="px-4 py-2.5 rounded-2xl text-sm font-semibold text-white inline-flex items-center gap-2 hover:opacity-95"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <Plus className="w-4 h-4" />
            <span>{t.admin.addBookBtn}</span>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {stats.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className="riwaq-card p-4 space-y-2 hover:border-[var(--gold)] transition"
          >
            <s.icon className="w-5 h-5 text-[var(--gold)]" />
            <div className="text-2xl font-bold text-[var(--text-main)]">{s.value}</div>
            <div className="text-xs text-[var(--text-muted)]">{s.label}</div>
          </Link>
        ))}
      </div>

      <div className="riwaq-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base text-[var(--text-main)]">
            {t.admin.recentBooksTitle}
          </h2>
          <Link
            href="/admin/books"
            className="text-xs font-semibold text-[var(--gold-dark)] hover:underline"
          >
            {t.admin.manageAllBooks} {arrow}
          </Link>
        </div>

        <div className="space-y-2.5">
          {allBooks.slice(0, 8).map((rawBook) => {
            const book = localizeBook(rawBook, locale);
            const scienceName = rawBook.science
              ? localizeScience(rawBook.science, locale).name
              : t.admin.noScience;
            const uploadedPdfs = rawBook.volumes.filter((v) => Boolean(v.pdfPath)).length;
            const nodeNames = rawBook.nodeBooks
              .map((nb) => localizeNode(nb.node, locale).name)
              .slice(0, 2);
            return (
              <div
                key={rawBook.id}
                className="riwaq-pill rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[var(--text-main)] truncate">
                    {book.title}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    {book.author} • {scienceName}
                    {nodeNames.length > 0 && ` • ${nodeNames.join("، ")}`}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)]">
                    {uploadedPdfs}/{rawBook.volumes.length} PDF
                  </span>
                  <Link
                    href={`/admin/books/${rawBook.id}`}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    {t.admin.editAndFiles}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
