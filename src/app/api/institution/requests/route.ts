import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { takeRateLimit } from "@/lib/login-rate-limit";
import { normalizePhone } from "@/lib/student";

const requestSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("add"),
    phone: z.string().trim().min(4, "رقم الهاتف مطلوب").max(32),
    dial: z.string().trim().regex(/^\+\d{1,4}$/, "رمز الدولة غير صالح"),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    kind: z.literal("remove"),
    userId: z.number().int().positive(),
    note: z.string().trim().max(500).optional(),
  }),
]);

async function myInstitution(userId: number): Promise<number | null> {
  const { rows } = await pool.query<{ institution_id: number | null }>(
    `SELECT institution_id FROM users WHERE id = $1 AND role = 'manager'`,
    [userId]
  );
  return rows[0]?.institution_id ?? null;
}

/** An institution manager asks the admin to add or remove a teacher. */
export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const institutionId = await myInstitution(me.id);
  if (!institutionId) return NextResponse.json({ error: "هذا لمسؤولي المؤسسات فقط" }, { status: 403 });
  if (!(await takeRateLimit(`inst-req:${me.id}`, 30, 60))) {
    return NextResponse.json({ error: "طلبات كثيرة، حاول لاحقاً" }, { status: 429 });
  }
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const d = parsed.data;

  let targetId: number;
  if (d.kind === "add") {
    const phone = normalizePhone(d.phone, d.dial);
    if (!phone) return NextResponse.json({ error: "رقم الهاتف غير صحيح" }, { status: 400 });
    const { rows } = await pool.query<{ id: number; role: string; institution_id: number | null }>(
      `SELECT id, role, institution_id FROM users WHERE phone = $1`,
      [phone]
    );
    const t = rows[0];
    if (!t) {
      return NextResponse.json(
        { error: "لا يوجد حساب بهذا الرقم. اطلب من الأستاذ أن ينشئ حساباً في الموقع أولاً." },
        { status: 404 }
      );
    }
    if ((t.role === "teacher" || t.role === "reviewer") && t.institution_id === institutionId) {
      return NextResponse.json({ error: "هذا الأستاذ ضمن مؤسستك مسبقاً" }, { status: 409 });
    }
    if (t.role === "admin" || t.role === "editor" || t.role === "manager") {
      return NextResponse.json({ error: "لا يمكن طلب هذا الحساب" }, { status: 400 });
    }
    targetId = t.id;
  } else {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM users WHERE id = $1 AND institution_id = $2 AND role IN ('teacher', 'reviewer')`,
      [d.userId, institutionId]
    );
    if (!rowCount) return NextResponse.json({ error: "الأستاذ ليس ضمن مؤسستك" }, { status: 404 });
    targetId = d.userId;
  }

  const dup = await pool.query(
    `SELECT 1 FROM institution_requests
      WHERE institution_id = $1 AND target_user_id = $2 AND kind = $3 AND status = 'pending'`,
    [institutionId, targetId, d.kind]
  );
  if (dup.rowCount) return NextResponse.json({ error: "يوجد طلب مماثل قيد المراجعة" }, { status: 409 });

  await pool.query(
    `INSERT INTO institution_requests (institution_id, requested_by, kind, target_user_id, note)
     VALUES ($1, $2, $3, $4, $5)`,
    [institutionId, me.id, d.kind, targetId, d.note?.trim() || null]
  );
  return NextResponse.json({ ok: true });
}
