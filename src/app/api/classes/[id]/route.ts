import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getOwnClass, newJoinCode } from "@/lib/classes";

const updateSchema = z.object({
  name: z.string().trim().min(2, "اكتب اسم الصف").max(80).optional(),
  newCode: z.boolean().optional(),
});

/** The teacher renames the class or replaces its code (the old code stops working). */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const cls = await getOwnClass(Number((await context.params).id), me.id);
  if (!cls) return NextResponse.json({ error: "الصف غير موجود" }, { status: 404 });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  if (parsed.data.name) await pool.query(`UPDATE classes SET name = $1 WHERE id = $2`, [parsed.data.name, cls.id]);
  if (parsed.data.newCode) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await pool.query(`UPDATE classes SET join_code = $1 WHERE id = $2`, [newJoinCode(), cls.id]);
        break;
      } catch {
        // Code collision: try another one.
      }
    }
  }
  return NextResponse.json({ ok: true });
}

/** The teacher deletes the class; its members and class shares go with it. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const cls = await getOwnClass(Number((await context.params).id), me.id);
  if (!cls) return NextResponse.json({ error: "الصف غير موجود" }, { status: 404 });
  await pool.query(`DELETE FROM classes WHERE id = $1`, [cls.id]);
  return NextResponse.json({ ok: true });
}
