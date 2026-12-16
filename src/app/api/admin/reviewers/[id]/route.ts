import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reviewerAssignments, sessions, users } from "@/db/schema";
import { getCurrentAdmin, hashPassword } from "@/lib/auth";

const updateSchema = z.object({
  name: z.string().trim().min(2).optional(),
  password: z.string().min(4, "كلمة المرور 4 أحرف على الأقل").optional(),
  scholarId: z.number().int().positive().nullable().optional(),
  bookIds: z.array(z.number().int().positive()).optional(),
});

async function loadReviewer(id: number) {
  const [u] = await db
    .select({ id: users.id, phone: users.phone })
    .from(users)
    .where(and(eq(users.id, id), eq(users.role, "reviewer")))
    .limit(1);
  return u ?? null;
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const reviewer = await loadReviewer(Number((await context.params).id));
  if (!reviewer) return NextResponse.json({ error: "المراجع غير موجود" }, { status: 404 });

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { name, password, scholarId, bookIds } = parsed.data;

  await db.transaction(async (tx) => {
    const patch: Partial<typeof users.$inferInsert> = {};
    if (name) patch.name = name;
    if (password) patch.passwordHash = hashPassword(password);
    if (scholarId !== undefined) patch.scholarId = scholarId;
    if (Object.keys(patch).length) await tx.update(users).set(patch).where(eq(users.id, reviewer.id));
    // A new password signs the teacher out everywhere.
    if (password) await tx.delete(sessions).where(eq(sessions.userId, reviewer.id));

    if (bookIds) {
      await tx.delete(reviewerAssignments).where(eq(reviewerAssignments.userId, reviewer.id));
      if (bookIds.length) {
        await tx
          .insert(reviewerAssignments)
          .values(bookIds.map((bookId) => ({ userId: reviewer.id, bookId })))
          .onConflictDoNothing();
      }
    }
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const reviewer = await loadReviewer(Number((await context.params).id));
  if (!reviewer) return NextResponse.json({ error: "المراجع غير موجود" }, { status: 404 });
  await db.delete(reviewerAssignments).where(eq(reviewerAssignments.userId, reviewer.id));
  if (reviewer.phone) {
    // A site account keeps existing: it goes back to being a teacher.
    await db.update(users).set({ role: "teacher", teacherStatus: "approved" }).where(eq(users.id, reviewer.id));
  } else {
    // Old email-only reviewer accounts are removed. Reviews and notes stay (their author link becomes empty).
    await db.delete(users).where(eq(users.id, reviewer.id));
  }
  return NextResponse.json({ ok: true });
}
