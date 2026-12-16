import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";
import { getClientIp, takeRateLimit } from "@/lib/login-rate-limit";
import { normalizePhone, registerSchema } from "@/lib/student";

export async function POST(request: NextRequest) {
  const parsed = registerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const d = parsed.data;
  const phone = normalizePhone(d.phone, d.dial);
  if (!phone) return NextResponse.json({ error: "رقم الهاتف غير صحيح" }, { status: 400 });

  // A handful of new accounts per hour from one network is plenty.
  const ip = getClientIp(request.headers);
  if (!(await takeRateLimit(`register:${ip}`, 10, 60))) {
    return NextResponse.json({ error: "محاولات كثيرة. حاول لاحقاً." }, { status: 429 });
  }

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone)).limit(1);
  if (existing) {
    return NextResponse.json({ error: "هذا الرقم مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك." }, { status: 409 });
  }

  try {
    const [u] = await db
      .insert(users)
      .values({
        name: d.name,
        phone,
        passwordHash: hashPassword(d.password),
        role: "student",
        gender: d.gender,
        country: d.country,
        city: d.city,
      })
      .returning({ id: users.id });
    await createSession(u.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    // Unique violation from a race between two sign-ups with the same number.
    if ((err as { code?: string }).code === "23505") {
      return NextResponse.json({ error: "هذا الرقم مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك." }, { status: 409 });
    }
    console.error("register failed:", err);
    return NextResponse.json({ error: "تعذّر إنشاء الحساب" }, { status: 500 });
  }
}
