import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { bookVolumes } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { storage } from "@/lib/storage";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const volId = Number(id);
  if (!Number.isInteger(volId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(bookVolumes)
    .where(eq(bookVolumes.id, volId))
    .limit(1);

  if (existing) {
    await db.delete(bookVolumes).where(eq(bookVolumes.id, volId));
    if (existing.pdfPath) await storage.delete(existing.pdfPath);
  }

  return NextResponse.json({ ok: true });
}
