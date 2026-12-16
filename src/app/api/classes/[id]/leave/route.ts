import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/** A student leaves a class. */
export async function POST(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const classId = Number((await context.params).id);
  if (!Number.isInteger(classId)) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  const { rowCount } = await pool.query(`DELETE FROM class_members WHERE class_id = $1 AND user_id = $2`, [classId, me.id]);
  if (!rowCount) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
