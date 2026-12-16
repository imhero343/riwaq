import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";
import { MAX_MEMBERS_PER_CLASS, normalizeJoinCode } from "@/lib/classes";

const joinSchema = z.object({ code: z.string().max(40) });

/** A student joins a class with the code the teacher gave. */
export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  // Codes are short, so guessing is rate limited.
  if (!(await takeRateLimit(`class-join:${me.id}`, 15, 60))) {
    return NextResponse.json({ error: "محاولات كثيرة، حاول بعد ساعة" }, { status: 429 });
  }
  const parsed = joinSchema.safeParse(await request.json().catch(() => null));
  const code = parsed.success ? normalizeJoinCode(parsed.data.code) : null;
  if (!code) return NextResponse.json({ error: "رمز الصف 6 أحرف وأرقام" }, { status: 400 });

  const { rows } = await pool.query<{ id: number; name: string; teacher_id: number; members: number }>(
    `SELECT c.id, c.name, c.teacher_id, (SELECT count(*)::int FROM class_members m WHERE m.class_id = c.id) AS members
       FROM classes c WHERE c.join_code = $1`,
    [code]
  );
  const cls = rows[0];
  if (!cls) return NextResponse.json({ error: "لا يوجد صف بهذا الرمز" }, { status: 404 });
  if (cls.teacher_id === me.id) return NextResponse.json({ error: "هذا صفك أنت" }, { status: 400 });
  if (cls.members >= MAX_MEMBERS_PER_CLASS) return NextResponse.json({ error: "الصف ممتلئ" }, { status: 400 });

  const ins = await pool.query(
    `INSERT INTO class_members (class_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [cls.id, me.id]
  );
  return NextResponse.json({ ok: true, id: cls.id, name: cls.name, already: ins.rowCount === 0 });
}
