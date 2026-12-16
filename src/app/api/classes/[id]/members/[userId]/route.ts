import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/** The teacher removes a student from the class. */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string; userId: string }> }
) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const p = await context.params;
  const classId = Number(p.id);
  const userId = Number(p.userId);
  if (!Number.isInteger(classId) || !Number.isInteger(userId)) {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }
  const { rowCount } = await pool.query(
    `DELETE FROM class_members m USING classes c
      WHERE m.class_id = $1 AND m.user_id = $2 AND c.id = m.class_id
        AND c.teacher_id = $3`,
    [classId, userId, me.id]
  );
  if (!rowCount) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
