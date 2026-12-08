import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { nodeBooks } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ linkId: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { linkId } = await context.params;
  const id = Number(linkId);
  if (!Number.isInteger(id)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  await db.delete(nodeBooks).where(eq(nodeBooks.id, id));
  return NextResponse.json({ ok: true });
}
