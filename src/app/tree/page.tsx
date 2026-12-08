import Link from "next/link";
import { asc } from "drizzle-orm";
import { GitBranch, Settings } from "lucide-react";
import { db } from "@/db";
import { curriculumNodes, nodeBooks } from "@/db/schema";
import { buildHierarchyTree } from "@/lib/tree";
import { SectionHeader } from "@/components/section-header";
import { PublicTreeExplorer } from "@/components/public-tree-explorer";

export const dynamic = "force-dynamic";
export const metadata = { title: "شجرة المناهج والمراحل الحوزوية" };

export default async function TreeDirectoryPage() {
  const [allNodes, allLinks] = await Promise.all([
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId }).from(nodeBooks),
  ]);

  const tree = buildHierarchyTree(allNodes, allLinks);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="riwaq-card p-6 space-y-5">
        <SectionHeader
          title="شجرة المناهج والمراحل الحوزوية"
          subtitle="استعرض الحوزات والمستويات والمراحل الفرعية كما رُتّبت في المنصة"
          icon={<GitBranch className="w-5 h-5" />}
        />

        <PublicTreeExplorer tree={tree} />

        <div className="pt-3 border-t border-[var(--border-soft)] flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span>إجمالي الفروع والمراحل: {allNodes.length}</span>
          <Link
            href="/admin/tree"
            className="inline-flex items-center gap-1.5 text-[var(--gold-dark)] font-semibold hover:underline"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>تعديل الشجرة من لوحة التحكم</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
