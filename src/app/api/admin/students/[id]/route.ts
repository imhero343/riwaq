import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { getCurrentAdmin, hashPassword } from "@/lib/auth";

const updateSchema = z.object({
  password: z.string().min(4, "كلمة المرور 4 أحرف على الأقل").max(200).optional(),
  teacherStatus: z.enum(["approved", "rejected"]).nullable().optional(),
});

async function loadStudent(id: number) {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, id), eq(users.role, "student")))
    .limit(1);
  return u ?? null;
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const student = await loadStudent(Number((await context.params).id));
  if (!student) return NextResponse.json({ error: "الطالب غير موجود" }, { status: 404 });

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { password, teacherStatus } = parsed.data;
  const patch: Partial<typeof users.$inferInsert> = {};
  if (password) patch.passwordHash = hashPassword(password);
  if (teacherStatus !== undefined) patch.teacherStatus = teacherStatus;
  if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, student.id));
  // A reset password signs the student out everywhere.
  if (password) await db.delete(sessions).where(eq(sessions.userId, student.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const student = await loadStudent(Number((await context.params).id));
  if (!student) return NextResponse.json({ error: "الطالب غير موجود" }, { status: 404 });
  await db.delete(users).where(eq(users.id, student.id));
  return NextResponse.json({ ok: true });
}
