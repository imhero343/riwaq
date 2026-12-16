import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";
import { MAX_ITEMS_PER_USER, annotationItemSchema, countUserAnnotations, upsertAnnotations } from "@/lib/annotations-server";

const bodySchema = z.object({
  volumeId: z.number().int().positive(),
  since: z.number().int().min(0),
  items: z.array(annotationItemSchema).max(500),
});

const PULL_LIMIT = 2000;

/**
 * Two-way sync for one book volume: the device sends the items it changed, and gets back
 * every item that changed on the server after its cursor. The newest edit of each item wins.
 */
export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  if (!(await takeRateLimit(`annot:${me.id}`, 120, 1))) {
    return NextResponse.json({ error: "طلبات كثيرة، حاول بعد قليل" }, { status: 429 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { volumeId, since, items } = parsed.data;

  const vol = await pool.query(`SELECT 1 FROM book_volumes WHERE id = $1`, [volumeId]);
  if (!vol.rowCount) return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });

  if (items.length) {
    if ((await countUserAnnotations(me.id)) + items.length > MAX_ITEMS_PER_USER) {
      return NextResponse.json({ error: "تجاوزت الحد الأقصى للتأشيرات" }, { status: 413 });
    }
    await upsertAnnotations(me.id, volumeId, items);
  }

  const { rows } = await pool.query<{ data: Record<string, unknown>; seq: string }>(
    `SELECT data, seq FROM annotations
      WHERE user_id = $1 AND volume_id = $2 AND seq > $3
      ORDER BY seq LIMIT ${PULL_LIMIT}`,
    [me.id, volumeId, since]
  );
  const cursor = rows.length ? Number(rows[rows.length - 1].seq) : since;
  return NextResponse.json({
    items: rows.map((r) => r.data),
    cursor,
    more: rows.length === PULL_LIMIT,
  });
}
