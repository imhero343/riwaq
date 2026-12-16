import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/** The manager withdraws a request that is still pending. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const id = Number((await context.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  const { rowCount } = await pool.query(
    `DELETE FROM institution_requests r USING users u
      WHERE r.id = $1 AND r.status = 'pending' AND u.id = $2 AND u.role = 'manager'
        AND r.institution_id = u.institution_id`,
    [id, me.id]
  );
  if (!rowCount) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
