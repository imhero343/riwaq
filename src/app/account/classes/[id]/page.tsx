import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getOwnClass } from "@/lib/classes";
import { ClassManager } from "@/components/account/class-manager";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "الصف", robots: { index: false } };

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getCurrentUser();
  if (!me) redirect(`/login?next=/account/classes/${id}`);
  const cls = await getOwnClass(Number(id), me.id);
  if (!cls) notFound();

  const [members, shares] = await Promise.all([
    pool.query<{ id: number; name: string; city: string | null; joined_at: Date }>(
      `SELECT u.id, u.name, u.city, m.joined_at
         FROM class_members m JOIN users u ON u.id = m.user_id
        WHERE m.class_id = $1
        ORDER BY u.name`,
      [cls.id]
    ),
    pool.query<{
      token: string;
      title: string | null;
      page_from: number | null;
      page_to: number | null;
      book_slug: string;
      book_title: string;
      volume_title: string;
    }>(
      `SELECT s.token, s.title, s.page_from, s.page_to, b.slug AS book_slug, b.title AS book_title, v.title AS volume_title
         FROM annotation_shares s
         JOIN book_volumes v ON v.id = s.volume_id
         JOIN books b ON b.id = v.book_id
        WHERE s.class_id = $1 AND s.revoked_at IS NULL
        ORDER BY s.created_at DESC`,
      [cls.id]
    ),
  ]);

  return (
    <ClassManager
      cls={{ id: cls.id, name: cls.name, joinCode: cls.join_code }}
      members={members.rows.map((m) => ({ id: m.id, name: m.name, city: m.city, joinedAt: m.joined_at.toISOString() }))}
      shares={shares.rows.map((s) => ({
        token: s.token,
        title: s.title,
        pageFrom: s.page_from,
        pageTo: s.page_to,
        bookSlug: s.book_slug,
        bookTitle: s.book_title,
        volumeTitle: s.volume_title,
      }))}
    />
  );
}
