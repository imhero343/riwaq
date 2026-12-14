import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { reviewerAssignments, users } from "@/db/schema";
import { getCurrentAdmin, hashPassword } from "@/lib/auth";

const createSchema = z.object({
  name: z.string().trim().min(2, "اسم الأستاذ مطلوب"),
  email: z.string().trim().toLowerCase().email("البريد الإلكتروني غير صالح"),
  password: z.string().min(4, "كلمة المرور 4 أحرف على الأقل"),
  scholarId: z.number().int().positive().nullable().optional(),
  bookIds: z.array(z.number().int().positive()).optional().default([]),
});

/** Create a reviewer (teacher) account and assign books. Admins only. */
export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { name, email, password, scholarId, bookIds } = parsed.data;

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) {
    return NextResponse.json({ error: "هذا البريد مستخدم مسبقاً" }, { status: 409 });
  }

  const [user] = await db
    .insert(users)
    .values({ name, email, passwordHash: hashPassword(password), role: "reviewer", scholarId: scholarId ?? null })
    .returning({ id: users.id });
  if (bookIds.length) {
    await db
      .insert(reviewerAssignments)
      .values(bookIds.map((bookId) => ({ userId: user.id, bookId })))
      .onConflictDoNothing();
  }
  return NextResponse.json({ ok: true, id: user.id });
}
