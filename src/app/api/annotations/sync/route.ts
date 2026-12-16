import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const coord = z.number().finite().min(-0.5).max(10);
const base = {
  id: z.string().min(8).max(64).regex(/^[\w-]+$/),
  page: z.number().int().min(1).max(20000),
  updatedAt: z.number().int().min(0).max(8.64e15),
  deleted: z.boolean().optional(),
};
const itemSchema = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("stroke"),
    tool: z.enum(["pen", "highlight"]),
    color,
    width: z.number().positive().max(0.2),
    points: z.array(coord).min(2).max(6000),
  }),
  z.object({
    ...base,
    kind: z.literal("note"),
    x: coord,
    y: coord,
    text: z.string().max(5000),
    color,
  }),
]);

const bodySchema = z.object({
  volumeId: z.number().int().positive(),
  since: z.number().int().min(0),
  items: z.array(itemSchema).max(500),
});

const PULL_LIMIT = 2000;
const MAX_ITEMS_PER_USER = 200_000;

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
    const { rows } = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM annotations WHERE user_id = $1`, [me.id]);
    if ((rows[0]?.n ?? 0) + items.length > MAX_ITEMS_PER_USER) {
      return NextResponse.json({ error: "تجاوزت الحد الأقصى للتأشيرات" }, { status: 413 });
    }
    // One statement for the whole batch; an item is only replaced by a newer edit,
    // and an id can never move to another user's or another volume's annotations.
    await pool.query(
      `INSERT INTO annotations (user_id, id, volume_id, page, data, updated_at, deleted)
       SELECT $1, r.id, $2, r.page, r.data, r."updatedAt", COALESCE(r.deleted, false)
         FROM jsonb_to_recordset($3::jsonb) AS r(id text, page int, data jsonb, "updatedAt" bigint, deleted boolean)
       ON CONFLICT (user_id, id) DO UPDATE SET
         page = EXCLUDED.page,
         data = EXCLUDED.data,
         updated_at = EXCLUDED.updated_at,
         deleted = EXCLUDED.deleted,
         seq = nextval('annotations_seq')
       WHERE annotations.updated_at < EXCLUDED.updated_at
         AND annotations.volume_id = EXCLUDED.volume_id`,
      [
        me.id,
        volumeId,
        JSON.stringify(
          items.map((i) => ({ id: i.id, page: i.page, data: i, updatedAt: i.updatedAt, deleted: Boolean(i.deleted) }))
        ),
      ]
    );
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
