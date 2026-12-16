import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";
import {
  clearLoginFailures,
  getClientIp,
  getLoginLockMinutes,
  recordLoginFailure,
} from "@/lib/login-rate-limit";
import { normalizePhone, studentLoginSchema } from "@/lib/student";

export async function POST(request: NextRequest) {
  const parsed = studentLoginSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const phone = normalizePhone(parsed.data.phone, parsed.data.dial);
  if (!phone) return NextResponse.json({ error: "رقم الهاتف غير صحيح" }, { status: 400 });

  const ip = getClientIp(request.headers);
  const lockMinutes = await getLoginLockMinutes(ip, phone);
  if (lockMinutes > 0) {
    return NextResponse.json(
      { error: `محاولات دخول خاطئة كثيرة. حاول مرة أخرى بعد ${lockMinutes} دقيقة.` },
      { status: 429, headers: { "Retry-After": String(lockMinutes * 60) } }
    );
  }

  const [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    await recordLoginFailure(ip, phone);
    return NextResponse.json({ error: "رقم الهاتف أو كلمة المرور غير صحيحة" }, { status: 401 });
  }

  await clearLoginFailures(phone);
  await createSession(user.id);
  return NextResponse.json({ ok: true });
}
