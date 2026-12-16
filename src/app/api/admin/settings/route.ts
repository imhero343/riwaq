import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { db } from "@/db";
import { siteSettings } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { contactSchema } from "@/lib/contact";
import { SITE_SETTINGS_TAG } from "@/lib/site-settings";

export async function PUT(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin || admin.role !== "admin") return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const parsed = contactSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  await db
    .insert(siteSettings)
    .values({ key: "contact", value: parsed.data, updatedAt: new Date() })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: parsed.data, updatedAt: new Date() } });
  revalidateTag(SITE_SETTINGS_TAG);
  return NextResponse.json({ ok: true });
}
