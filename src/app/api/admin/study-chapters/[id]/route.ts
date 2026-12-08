import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studyChapters } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const chapterId = Number(id);
  if (!Number.isInteger(chapterId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  await db.delete(studyChapters).where(eq(studyChapters.id, chapterId));
  return NextResponse.json({ ok: true });
}
