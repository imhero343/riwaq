import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";
import { canPublish, getShare, listMyShares, newShareToken } from "@/lib/shares";

const createSchema = z
  .object({
    volumeId: z.number().int().positive(),
    pageFrom: z.number().int().min(1).max(20000).nullable().optional(),
    pageTo: z.number().int().min(1).max(20000).nullable().optional(),
    kinds: z.enum(["all", "marks", "notes"]).default("all"),
    title: z.string().trim().max(120).nullable().optional(),
    publish: z.boolean().optional(),
    // Share with one of my classes only.
    classId: z.number().int().positive().nullable().optional(),
  })
  .refine((d) => d.pageFrom == null || d.pageTo == null || d.pageFrom <= d.pageTo, "نطاق الصفحات غير صحيح");

/** My active share links for one volume. */
export async function GET(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const volumeId = Number(request.nextUrl.searchParams.get("volumeId"));
  if (!Number.isInteger(volumeId) || volumeId <= 0) return NextResponse.json({ shares: [] });
  return NextResponse.json({ shares: await listMyShares(me.id, volumeId) });
}

/** Creates a share link for some of my annotations on one volume. */
export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  if (!(await takeRateLimit(`share:${me.id}`, 30, 60))) {
    return NextResponse.json({ error: "روابط كثيرة، حاول لاحقاً" }, { status: 429 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const d = parsed.data;
  const vol = await pool.query(`SELECT 1 FROM book_volumes WHERE id = $1`, [d.volumeId]);
  if (!vol.rowCount) return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });

  let publish = false;
  let classId: number | null = null;
  if (d.publish || d.classId) {
    const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, me.id)).limit(1);
    if (!u || !canPublish(u)) return NextResponse.json({ error: "النشر للأساتذة فقط" }, { status: 403 });
    if (d.classId) {
      const own = await pool.query(`SELECT 1 FROM classes WHERE id = $1 AND teacher_id = $2`, [d.classId, me.id]);
      if (!own.rowCount) return NextResponse.json({ error: "الصف غير موجود" }, { status: 404 });
      classId = d.classId;
    } else {
      publish = true;
    }
  }

  const token = newShareToken();
  await pool.query(
    `INSERT INTO annotation_shares (token, owner_id, volume_id, page_from, page_to, kinds, title, published, class_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [token, me.id, d.volumeId, d.pageFrom ?? null, d.pageTo ?? null, d.kinds, d.title?.trim() || null, publish, classId]
  );
  return NextResponse.json({ share: await getShare(token) });
}
