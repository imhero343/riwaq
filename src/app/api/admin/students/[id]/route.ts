import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, pool } from "@/db";
import { sessions, users } from "@/db/schema";
import { getCurrentAdmin, hashPassword } from "@/lib/auth";
import { MEMBER_ROLES } from "@/lib/roles";

const updateSchema = z.object({
  password: z.string().min(4, "كلمة المرور 4 أحرف على الأقل").max(200).optional(),
  // A student's "I'm a teacher" request: approving makes the account a teacher.
  teacherStatus: z.enum(["approved", "rejected"]).nullable().optional(),
  role: z.enum(MEMBER_ROLES).optional(),
  institutionId: z.number().int().positive().nullable().optional(),
});

/** Any account that signed up on the site (not the admin's own staff accounts). */
async function loadMember(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [u] = await db
    .select({ id: users.id, role: users.role, institutionId: users.institutionId })
    .from(users)
    .where(and(eq(users.id, id), inArray(users.role, [...MEMBER_ROLES])))
    .limit(1);
  return u ?? null;
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const member = await loadMember(Number((await context.params).id));
  if (!member) return NextResponse.json({ error: "الحساب غير موجود" }, { status: 404 });

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { password, teacherStatus, role, institutionId } = parsed.data;
  const patch: Partial<typeof users.$inferInsert> = {};
  if (password) patch.passwordHash = hashPassword(password);

  if (teacherStatus !== undefined) {
    patch.teacherStatus = teacherStatus;
    if (teacherStatus === "approved" && member.role === "student") patch.role = "teacher";
    if (teacherStatus !== "approved" && member.role === "teacher") patch.role = "student";
  }
  if (role !== undefined) {
    patch.role = role;
    patch.teacherStatus = role === "teacher" || role === "reviewer" ? "approved" : null;
  }
  if (institutionId !== undefined) {
    if (institutionId != null) {
      const ok = await pool.query(`SELECT 1 FROM institutions WHERE id = $1`, [institutionId]);
      if (!ok.rowCount) return NextResponse.json({ error: "المؤسسة غير موجودة" }, { status: 404 });
    }
    patch.institutionId = institutionId;
  }
  const finalRole = patch.role ?? member.role;
  const finalInstitution = patch.institutionId !== undefined ? patch.institutionId : member.institutionId;
  if (finalRole === "manager" && !finalInstitution) {
    return NextResponse.json({ error: "اختر المؤسسة التي يديرها" }, { status: 400 });
  }
  // A student belongs to no institution as staff.
  if (finalRole === "student") patch.institutionId = null;

  if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, member.id));
  // A reset password signs the account out everywhere.
  if (password) await db.delete(sessions).where(eq(sessions.userId, member.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const member = await loadMember(Number((await context.params).id));
  if (!member) return NextResponse.json({ error: "الحساب غير موجود" }, { status: 404 });
  await db.delete(users).where(eq(users.id, member.id));
  return NextResponse.json({ ok: true });
}
