import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { books, curriculumNodes, nodeBooks, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getServerLocale } from "@/lib/i18n-server";
import { localizeBook, localizeNode } from "@/lib/i18n";
import { buildHierarchyTree, flattenTreeForSelect } from "@/lib/tree";
import { AccountView } from "@/components/account/account-view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "حسابي", robots: { index: false } };

export default async function AccountPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login?next=/account");
  const locale = await getServerLocale();

  const [u] = await db.select().from(users).where(eq(users.id, me.id)).limit(1);
  if (!u) redirect("/login");
  if (u.role !== "student") {
    return <AccountView staff={{ name: u.name, role: u.role }} />;
  }

  const [rawNodes, links, bookRows] = await Promise.all([
    db.select().from(curriculumNodes).orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.select({ nodeId: nodeBooks.nodeId, bookId: nodeBooks.bookId }).from(nodeBooks),
    db
      .select({
        id: books.id,
        slug: books.slug,
        title: books.title,
        author: books.author,
        translations: books.translations,
      })
      .from(books)
      .orderBy(asc(books.title)),
  ]);
  const nodes = rawNodes.map((n) => localizeNode(n, locale));
  const flat = flattenTreeForSelect(buildHierarchyTree(nodes, links));

  // Each node's top-level ancestor, so the stage list can follow the chosen seminary.
  const parentOf = new Map(nodes.map((n) => [n.id, n.parentId]));
  const rootOf = (id: number) => {
    let cur = id;
    for (let i = 0; i < 50; i++) {
      const p = parentOf.get(cur);
      if (p == null) return cur;
      cur = p;
    }
    return cur;
  };

  return (
    <AccountView
      student={{
        name: u.name,
        phone: u.phone ?? "",
        gender: (u.gender as "male" | "female" | null) ?? null,
        country: u.country ?? "",
        city: u.city ?? "",
        hawzaNodeId: u.hawzaNodeId,
        hawzaOther: u.hawzaOther,
        stageNodeId: u.stageNodeId,
        studyBookIds: u.studyBookIds ?? [],
        teacherStatus: (u.teacherStatus as "pending" | "approved" | "rejected" | null) ?? null,
      }}
      hawzas={nodes.filter((n) => n.parentId == null).map((n) => ({ id: n.id, name: n.name }))}
      stages={flat
        .filter((o) => o.depth > 0)
        .map((o) => ({ ...o, rootId: rootOf(o.id) }))}
      books={bookRows.map((b) => {
        const lb = localizeBook({ ...b, description: null }, locale);
        return { id: b.id, slug: b.slug, title: lb.title, author: lb.author };
      })}
    />
  );
}
