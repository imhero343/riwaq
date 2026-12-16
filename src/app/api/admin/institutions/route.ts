import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/db";
import { getCurrentAdmin } from "@/lib/auth";
import { institutionSchema } from "./schema";

/** The admin adds an institution (a hawza or an Islamic college). */
export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const parsed = institutionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const d = parsed.data;
  const { rows } = await pool.query<{ id: number }>(
    `INSERT INTO institutions (name, kind, country, city, hawza_node_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [d.name, d.kind, d.country || null, d.city || null, d.hawzaNodeId ?? null]
  );
  return NextResponse.json({ ok: true, id: rows[0].id });
}
