import { z } from "zod";
import { pool } from "@/db";

/** Server-side validation and storage shared by sync and import. */

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const coord = z.number().finite().min(-0.5).max(10);
const base = {
  id: z.string().min(8).max(64).regex(/^[\w-]+$/),
  page: z.number().int().min(1).max(20000),
  updatedAt: z.number().int().min(0).max(8.64e15),
  deleted: z.boolean().optional(),
};

export const annotationItemSchema = z.discriminatedUnion("kind", [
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

export type ServerAnnotationItem = z.infer<typeof annotationItemSchema>;

export const MAX_ITEMS_PER_USER = 200_000;

export async function countUserAnnotations(userId: number): Promise<number> {
  const { rows } = await pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM annotations WHERE user_id = $1`, [userId]);
  return rows[0]?.n ?? 0;
}

/**
 * Stores items for one volume. An item is only replaced by a newer edit, and an id
 * can never move to another user's or another volume's annotations.
 * Returns how many rows were inserted or updated.
 */
export async function upsertAnnotations(userId: number, volumeId: number, items: ServerAnnotationItem[]): Promise<number> {
  if (!items.length) return 0;
  const { rowCount } = await pool.query(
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
      userId,
      volumeId,
      JSON.stringify(items.map((i) => ({ id: i.id, page: i.page, data: i, updatedAt: i.updatedAt, deleted: Boolean(i.deleted) }))),
    ]
  );
  return rowCount ?? 0;
}
