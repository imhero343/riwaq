import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { destroyAllSessions, getCurrentUser, getSessionToken, hashPassword, verifyPassword } from "@/lib/auth";
import { changePasswordSchema } from "@/lib/student";

export async function POST(request: NextRequest) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "سجّل الدخول أولاً" }, { status: 401 });
  const parsed = changePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const [u] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, me.id)).limit(1);
  if (!u || !verifyPassword(parsed.data.current, u.hash)) {
    return NextResponse.json({ error: "كلمة المرور الحالية غير صحيحة" }, { status: 400 });
  }
  await db.update(users).set({ passwordHash: hashPassword(parsed.data.next) }).where(eq(users.id, me.id));
  // Other devices are signed out; this one stays signed in.
  await destroyAllSessions(me.id, await getSessionToken());
  return NextResponse.json({ ok: true });
}
