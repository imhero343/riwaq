import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";
import { isTeacher } from "@/lib/roles";
import { listTeacherClasses, MAX_CLASSES_PER_TEACHER, newJoinCode } from "@/lib/classes";

const createSchema = z.object({ name: z.string().trim().min(2, "اكتب اسم الصف").max(80) });

/** My classes (as a teacher). */
export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  if (!isTeacher(me.role)) return NextResponse.json({ classes: [] });
  return NextResponse.json({ classes: await listTeacherClasses(me.id) });
}

/** A teacher creates a class and gets its join code. */
export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  if (!isTeacher(me.role)) return NextResponse.json({ error: "إنشاء الصفوف للأساتذة فقط" }, { status: 403 });
  if (!(await takeRateLimit(`class-create:${me.id}`, 20, 60))) {
    return NextResponse.json({ error: "حاول لاحقاً" }, { status: 429 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { rows: countRows } = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM classes WHERE teacher_id = $1`,
    [me.id]
  );
  if (countRows[0].n >= MAX_CLASSES_PER_TEACHER) {
    return NextResponse.json({ error: "وصلت إلى الحد الأعلى للصفوف" }, { status: 400 });
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const { rows } = await pool.query<{ id: number; join_code: string }>(
      `INSERT INTO classes (teacher_id, name, join_code) VALUES ($1, $2, $3)
       ON CONFLICT (join_code) DO NOTHING RETURNING id, join_code`,
      [me.id, parsed.data.name, newJoinCode()]
    );
    if (rows[0]) return NextResponse.json({ id: rows[0].id, joinCode: rows[0].join_code });
  }
  return NextResponse.json({ error: "تعذّر إنشاء الصف" }, { status: 500 });
}
