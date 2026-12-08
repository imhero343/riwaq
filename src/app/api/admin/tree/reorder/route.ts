import { NextRequest, NextResponse } from "next/server";
import { asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { curriculumNodes } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

const reorderSchema = z.object({
  nodeId: z.number().int().positive(),
  direction: z.enum(["up", "down"]),
});

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const body = await request.json();
  const parsed = reorderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const { nodeId, direction } = parsed.data;
  const [target] = await db
    .select()
    .from(curriculumNodes)
    .where(eq(curriculumNodes.id, nodeId))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "العقدة غير موجودة" }, { status: 404 });
  }

  const siblings = await db
    .select()
    .from(curriculumNodes)
    .where(
      target.parentId === null
        ? isNull(curriculumNodes.parentId)
        : eq(curriculumNodes.parentId, target.parentId)
    )
    .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id));

  const idx = siblings.findIndex((s) => s.id === nodeId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) {
    return NextResponse.json({ ok: true });
  }

  // Reorder cleanly by normalizing sequential sortOrder values
  const reordered = [...siblings];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(swapIdx, 0, moved);

  for (let i = 0; i < reordered.length; i++) {
    await db
      .update(curriculumNodes)
      .set({ sortOrder: i + 1 })
      .where(eq(curriculumNodes.id, reordered[i].id));
  }

  return NextResponse.json({ ok: true });
}
