import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";
import {
  MAX_ITEMS_PER_USER,
  annotationItemSchema,
  countUserAnnotations,
  upsertAnnotations,
  type ServerAnnotationItem,
} from "@/lib/annotations-server";

const MAX_BYTES = 25 * 1024 * 1024;

const fileSchema = z.object({
  format: z.literal("riwaq-annotations-v1"),
  volumes: z
    .array(
      z.object({
        volumeId: z.number().int().positive(),
        volumeTitle: z.string().max(300).optional(),
        bookSlug: z.string().max(300),
        items: z.array(z.unknown()).max(MAX_ITEMS_PER_USER),
      })
    )
    .max(2000),
});

/**
 * Restores a backup file. Items keep their ids, so importing the same file twice changes
 * nothing, and an item already edited more recently on the account is kept.
 */
export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  if (!(await takeRateLimit(`annot-import:${me.id}`, 10, 60))) {
    return NextResponse.json({ error: "محاولات كثيرة، حاول لاحقاً" }, { status: 429 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return NextResponse.json({ error: "الملف كبير جداً" }, { status: 413 });
  }

  const text = await request.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: "الملف كبير جداً" }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "الملف ليس ملف تأشيرات من رِواق" }, { status: 400 });
  }
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "الملف ليس ملف تأشيرات من رِواق" }, { status: 400 });

  let imported = 0;
  let skipped = 0;
  let missingBooks = 0;
  let total = await countUserAnnotations(me.id);

  for (const vol of parsed.data.volumes) {
    // Same volume id if it still belongs to the same book; otherwise match by book + volume title.
    const { rows } = await pool.query<{ id: number }>(
      `SELECT v.id FROM book_volumes v JOIN books b ON b.id = v.book_id
        WHERE b.slug = $1
        ORDER BY (v.id = $2) DESC, (v.title = $3) DESC, v.sort_order, v.volume_number, v.id
        LIMIT 1`,
      [vol.bookSlug, vol.volumeId, vol.volumeTitle ?? ""]
    );
    const target = rows[0]?.id;
    if (!target) {
      missingBooks++;
      skipped += vol.items.length;
      continue;
    }
    const valid: ServerAnnotationItem[] = [];
    for (const raw of vol.items) {
      const r = annotationItemSchema.safeParse(raw);
      if (r.success) valid.push(r.data);
      else skipped++;
    }
    for (let i = 0; i < valid.length; i += 1000) {
      const chunk = valid.slice(i, i + 1000);
      if (total + chunk.length > MAX_ITEMS_PER_USER) {
        return NextResponse.json({ error: "تجاوزت الحد الأقصى للتأشيرات", imported }, { status: 413 });
      }
      const n = await upsertAnnotations(me.id, target, chunk);
      imported += n;
      total += n;
    }
  }

  return NextResponse.json({ imported, skipped, missingBooks });
}
