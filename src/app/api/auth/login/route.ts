import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";
import {
  clearLoginFailures,
  getClientIp,
  getLoginLockMinutes,
  recordLoginFailure,
} from "@/lib/login-rate-limit";

const loginSchema = z.object({
  email: z.string().email("البريد الإلكتروني غير صالح"),
  password: z.string().min(4, "كلمة المرور مطلوبة"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const ip = getClientIp(request.headers);

    const lockMinutes = await getLoginLockMinutes(ip, email);
    if (lockMinutes > 0) {
      return NextResponse.json(
        {
          error: `محاولات دخول خاطئة كثيرة. حاول مرة أخرى بعد ${lockMinutes} دقيقة.`,
        },
        { status: 429, headers: { "Retry-After": String(lockMinutes * 60) } }
      );
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      await recordLoginFailure(ip, email);
      return NextResponse.json(
        { error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" },
        { status: 401 }
      );
    }

    await clearLoginFailures(email);
    await createSession(user.id);
    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "حدث خطأ أثناء تسجيل الدخول" }, { status: 500 });
  }
}
