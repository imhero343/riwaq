import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { supplements } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { storage } from "@/lib/storage";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const supId = Number(id);
  if (!Number.isInteger(supId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(supplements)
    .where(eq(supplements.id, supId))
    .limit(1);

  if (existing) {
    await db.delete(supplements).where(eq(supplements.id, supId));
    if (existing.filePath) await storage.delete(existing.filePath);
  }

  return NextResponse.json({ ok: true });
}
