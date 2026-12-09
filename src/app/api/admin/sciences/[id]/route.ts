import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sciences } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

const scienceTranslationLocaleSchema = z
  .object({
    name: z.string().optional(),
    description: z.string().optional(),
  })
  .optional();

const updateScienceSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional().nullable(),
  translations: z
    .object({
      fa: scienceTranslationLocaleSchema,
      en: scienceTranslationLocaleSchema,
    })
    .optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const { id } = await context.params;
  const scienceId = Number(id);
  if (!Number.isInteger(scienceId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const body = await request.json();
  const parsed = updateScienceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const updates: Record<string, unknown> = {};
  if (d.name !== undefined) updates.name = d.name.trim();
  if (d.description !== undefined) updates.description = d.description?.trim() || null;
  if (d.translations !== undefined) updates.translations = d.translations;

  const [updated] = await db
    .update(sciences)
    .set(updates)
    .where(eq(sciences.id, scienceId))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  }
  return NextResponse.json({ science: updated });
}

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
