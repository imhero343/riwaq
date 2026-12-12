import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { scholars } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { normalizeArabic } from "@/lib/arabic";
import { slugifyScholarName } from "@/lib/scholars";

const updateScholarSchema = z.object({
  name: z.string().trim().min(2).optional(),
  slug: z.string().trim().min(2).optional(),
  role: z.enum(["author", "teacher", "both"]).optional(),
  title: z.string().trim().optional().nullable(),
  era: z.string().trim().optional().nullable(),
  hawza: z.string().trim().optional().nullable(),
  bio: z.string().trim().optional().nullable(),
  avatarPath: z.string().trim().optional().nullable(),
  youtubeUrl: z.string().trim().optional().nullable(),
  websiteUrl: z.string().trim().optional().nullable(),
  isFeatured: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const scholarId = Number(id);
  if (!Number.isInteger(scholarId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateScholarSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };

    if (d.name !== undefined) {
      updates.name = d.name;
      updates.normalizedName = normalizeArabic(d.name);
    }
    if (d.slug !== undefined) {
      const cleanSlug = slugifyScholarName(d.slug);
      const [conflict] = await db
        .select({ id: scholars.id })
        .from(scholars)
        .where(and(eq(scholars.slug, cleanSlug), ne(scholars.id, scholarId)))
        .limit(1);
      if (conflict) {
        return NextResponse.json(
          { error: "هذا الرابط (Slug) مستخدم بالفعل لعالِم آخر" },
          { status: 409 }
        );
      }
      updates.slug = cleanSlug;
    }
    if (d.role !== undefined) updates.role = d.role;
    if (d.title !== undefined) updates.title = d.title || null;
    if (d.era !== undefined) updates.era = d.era || null;
    if (d.hawza !== undefined) updates.hawza = d.hawza || null;
    if (d.bio !== undefined) updates.bio = d.bio || null;
    if (d.avatarPath !== undefined) updates.avatarPath = d.avatarPath || null;
    if (d.youtubeUrl !== undefined) updates.youtubeUrl = d.youtubeUrl || null;
    if (d.websiteUrl !== undefined) updates.websiteUrl = d.websiteUrl || null;
    if (d.isFeatured !== undefined) updates.isFeatured = d.isFeatured;
    if (d.sortOrder !== undefined) updates.sortOrder = d.sortOrder;

    const [updated] = await db
      .update(scholars)
      .set(updates)
      .where(eq(scholars.id, scholarId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
    }

    return NextResponse.json({ scholar: updated });
  } catch (err) {
    console.error("Update scholar error:", err);
    return NextResponse.json({ error: "فشل تحديث البيانات" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const scholarId = Number(id);
  if (!Number.isInteger(scholarId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const [deleted] = await db
    .delete(scholars)
    .where(eq(scholars.id, scholarId))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id: scholarId });
}
