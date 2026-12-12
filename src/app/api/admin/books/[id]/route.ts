import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { books, bookVolumes, nodeBooks, supplements } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { normalizeArabic } from "@/lib/arabic";
import { storage } from "@/lib/storage";

const bookTranslationLocaleSchema = z
  .object({
    title: z.string().optional(),
    subtitle: z.string().optional(),
    author: z.string().optional(),
    investigator: z.string().optional(),
    description: z.string().optional(),
    studyOverview: z.string().optional(),
  })
  .optional();

const updateBookSchema = z.object({
  title: z.string().min(2).optional(),
  subtitle: z.string().optional().nullable(),
  author: z.string().min(2).optional(),
  investigator: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  coverPath: z.string().optional().nullable(),
  scienceId: z.number().int().positive().optional().nullable(),
  authorScholarId: z.number().int().positive().optional().nullable(),
  nodeIds: z.array(z.number().int().positive()).optional(),
  telegramUrl: z.string().optional().nullable(),
  translations: z
    .object({
      fa: bookTranslationLocaleSchema,
      en: bookTranslationLocaleSchema,
    })
    .optional(),
  isPublished: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateBookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) {
      updates.title = d.title.trim();
      updates.normalizedTitle = normalizeArabic(d.title);
    }
    if (d.author !== undefined) {
      updates.author = d.author.trim();
      updates.normalizedAuthor = normalizeArabic(d.author);
    }
    if (d.subtitle !== undefined) updates.subtitle = d.subtitle?.trim() || null;
    if (d.investigator !== undefined) updates.investigator = d.investigator?.trim() || null;
    if (d.description !== undefined) updates.description = d.description?.trim() || null;
    if (d.coverPath !== undefined) updates.coverPath = d.coverPath || null;
    if (d.scienceId !== undefined) updates.scienceId = d.scienceId ?? null;
    if (d.authorScholarId !== undefined)
      updates.authorScholarId = d.authorScholarId ?? null;
    if (d.telegramUrl !== undefined) updates.telegramUrl = d.telegramUrl?.trim() || null;
    if (d.translations !== undefined) updates.translations = d.translations;
    if (d.isPublished !== undefined) updates.isPublished = d.isPublished;
    if (d.isFeatured !== undefined) updates.isFeatured = d.isFeatured;

    const [updated] = await db
      .update(books)
      .set(updates)
      .where(eq(books.id, bookId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
    }

    // Sync assigned tree nodes cleanly if provided
    if (d.nodeIds !== undefined) {
      const existingLinks = await db
        .select()
        .from(nodeBooks)
        .where(eq(nodeBooks.bookId, bookId));
      const desiredSet = new Set(d.nodeIds);
      const existingSet = new Set(existingLinks.map((l) => l.nodeId));

      for (const link of existingLinks) {
        if (!desiredSet.has(link.nodeId)) {
          await db.delete(nodeBooks).where(eq(nodeBooks.id, link.id));
        }
      }
      for (const nId of desiredSet) {
        if (!existingSet.has(nId)) {
          await db
            .insert(nodeBooks)
            .values({ nodeId: nId, bookId })
            .onConflictDoNothing();
        }
      }
    }

    return NextResponse.json({ book: updated });
  } catch (err) {
    console.error("Update book error:", err);
    return NextResponse.json({ error: "تعذر تحديث الكتاب" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
  }

  const vols = await db.select().from(bookVolumes).where(eq(bookVolumes.bookId, bookId));
  const sups = await db.select().from(supplements).where(eq(supplements.bookId, bookId));

  await db.delete(books).where(eq(books.id, bookId));

  if (existing.coverPath) await storage.delete(existing.coverPath);
  for (const v of vols) {
    if (v.pdfPath) await storage.delete(v.pdfPath);
  }
  for (const s of sups) {
    if (s.filePath) await storage.delete(s.filePath);
  }

  return NextResponse.json({ ok: true });
}
