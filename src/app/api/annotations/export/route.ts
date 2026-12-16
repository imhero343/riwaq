import { NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Downloads all of the student's annotations as a backup file (riwaq-annotations-v1). */
export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });

  const { rows } = await pool.query<{
    volume_id: number;
    volume_title: string;
    book_slug: string;
    book_title: string;
    data: Record<string, unknown>;
  }>(
    `SELECT a.volume_id, v.title AS volume_title, b.slug AS book_slug, b.title AS book_title, a.data
       FROM annotations a
       JOIN book_volumes v ON v.id = a.volume_id
       JOIN books b ON b.id = v.book_id
      WHERE a.user_id = $1 AND a.deleted = false
      ORDER BY b.title, v.id, a.page`,
    [me.id]
  );

  const byVolume = new Map<number, { volumeId: number; volumeTitle: string; bookSlug: string; bookTitle: string; items: unknown[] }>();
  for (const r of rows) {
    let v = byVolume.get(r.volume_id);
    if (!v) {
      v = { volumeId: r.volume_id, volumeTitle: r.volume_title, bookSlug: r.book_slug, bookTitle: r.book_title, items: [] };
      byVolume.set(r.volume_id, v);
    }
    v.items.push(r.data);
  }

  const body = {
    format: "riwaq-annotations-v1",
    exportedAt: new Date().toISOString(),
    owner: me.name,
    volumes: [...byVolume.values()],
  };
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="riwaq-annotations-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
