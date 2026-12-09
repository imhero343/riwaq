import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { curriculumNodes } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { getDescendantNodeIds } from "@/lib/tree";

const nodeTranslationLocaleSchema = z
  .object({
    name: z.string().optional(),
    nodeType: z.string().optional(),
    description: z.string().optional(),
  })
  .optional();

const updateNodeSchema = z.object({
  name: z.string().min(1).optional(),
  nodeType: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  translations: z
    .object({
      fa: nodeTranslationLocaleSchema,
      en: nodeTranslationLocaleSchema,
    })
    .optional(),
  parentId: z.number().int().positive().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const nodeId = Number(id);
  if (!Number.isInteger(nodeId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateNodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = {};

    if (d.parentId !== undefined) {
      if (d.parentId === nodeId) {
        return NextResponse.json(
          { error: "لا يمكن نقل العقدة داخل نفسها" },
          { status: 400 }
        );
      }
      if (d.parentId !== null) {
        const allNodes = await db.select().from(curriculumNodes);
        const descendants = getDescendantNodeIds(allNodes, nodeId);
        if (descendants.includes(d.parentId)) {
          return NextResponse.json(
            { error: "لا يمكن نقل العقدة داخل أحد فروعها الفرعية" },
            { status: 400 }
          );
        }
      }
      updates.parentId = d.parentId;
    }

    if (d.name !== undefined) updates.name = d.name.trim();
    if (d.nodeType !== undefined) updates.nodeType = d.nodeType.trim();
    if (d.description !== undefined) updates.description = d.description?.trim() || null;
    if (d.translations !== undefined) updates.translations = d.translations;
    if (d.sortOrder !== undefined) updates.sortOrder = d.sortOrder;

    const [updated] = await db
      .update(curriculumNodes)
      .set(updates)
      .where(eq(curriculumNodes.id, nodeId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "العقدة غير موجودة" }, { status: 404 });
    }
    return NextResponse.json({ node: updated });
  } catch (err) {
    console.error("Update node error:", err);
    return NextResponse.json({ error: "تعذر تعديل العقدة" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const nodeId = Number(id);
  if (!Number.isInteger(nodeId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  await db.delete(curriculumNodes).where(eq(curriculumNodes.id, nodeId));
  return NextResponse.json({ ok: true });
}
