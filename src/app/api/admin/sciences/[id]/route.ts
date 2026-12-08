import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sciences } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const { id } = await context.params;
  await db.delete(sciences).where(eq(sciences.id, Number(id)));
  return NextResponse.json({ ok: true });
}
