import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { books, curriculumNodes, nodeBooks, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getServerLocale } from "@/lib/i18n-server";
import { localizeBook, localizeNode } from "@/lib/i18n";
import { buildHierarchyTree, flattenTreeForSelect } from "@/lib/tree";
import { AccountView } from "@/components/account/account-view";
import { isTeacher } from "@/lib/roles";
import { listJoinedClasses, listTeacherClasses } from "@/lib/classes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "حسابي", robots: { index: false } };

export default async function AccountPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login?next=/account");
  const locale = await getServerLocale();

  const [u] = await db.select().from(users).where(eq(users.id, me.id)).limit(1);
  if (!u) redirect("/login");
  // Email-only accounts (the ADMIN_EMAIL admin, old reviewers) have no student profile.
  // A site account made editor/admin keeps its profile, annotations and classes.
  if (!u.phone) {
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

  const [joinedClasses, teacherClasses, institutionRows] = await Promise.all([
    listJoinedClasses(u.id),
    isTeacher(u.role) ? listTeacherClasses(u.id) : Promise.resolve([]),
    u.institutionId
      ? pool.query<{ name: string }>(`SELECT name FROM institutions WHERE id = $1`, [u.institutionId])
      : Promise.resolve({ rows: [] as Array<{ name: string }> }),
  ]);

  // Per book volume: how many marks and notes the student has.
  const { rows: annRows } = await pool.query<{
    volume_id: number;
    volume_title: string;
    book_slug: string;
    book_title: string;
    strokes: number;
    notes: number;
  }>(
    `SELECT a.volume_id, v.title AS volume_title, b.slug AS book_slug, b.title AS book_title,
            count(*) FILTER (WHERE a.data->>'kind' = 'stroke')::int AS strokes,
            count(*) FILTER (WHERE a.data->>'kind' = 'note')::int AS notes
       FROM annotations a
       JOIN book_volumes v ON v.id = a.volume_id
       JOIN books b ON b.id = v.book_id
      WHERE a.user_id = $1 AND a.deleted = false
      GROUP BY a.volume_id, v.title, b.slug, b.title
      ORDER BY b.title, a.volume_id`,
    [u.id]
  );

  return (
    <AccountView
      role={u.role}
      institutionName={institutionRows.rows[0]?.name ?? null}
      joinedClasses={joinedClasses}
      teacherClasses={teacherClasses}
      annotations={annRows.map((r) => ({
        volumeId: r.volume_id,
        volumeTitle: r.volume_title,
        bookSlug: r.book_slug,
        bookTitle: r.book_title,
        strokes: r.strokes,
        notes: r.notes,
      }))}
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
