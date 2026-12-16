import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { institutionSchema } from "../schema";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const parsed = institutionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const d = parsed.data;
  const { rowCount } = await pool.query(
    `UPDATE institutions SET name = $1, kind = $2, country = $3, city = $4, hawza_node_id = $5 WHERE id = $6`,
    [d.name, d.kind, d.country || null, d.city || null, d.hawzaNodeId ?? null, Number((await context.params).id)]
  );
  if (!rowCount) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

/** Deleting an institution turns its managers back into students; its teachers stay teachers. */
export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const id = Number((await context.params).id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  await pool.query(`UPDATE users SET role = 'student' WHERE role = 'manager' AND institution_id = $1`, [id]);
  const { rowCount } = await pool.query(`DELETE FROM institutions WHERE id = $1`, [id]);
  if (!rowCount) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
