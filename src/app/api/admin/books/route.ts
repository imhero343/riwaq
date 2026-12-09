import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { books, nodeBooks } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { normalizeArabic, slugifyArabic } from "@/lib/arabic";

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

const createBookSchema = z.object({
  title: z.string().min(2, "عنوان الكتاب مطلوب"),
  subtitle: z.string().optional().nullable(),
  slug: z.string().optional(),
  author: z.string().min(2, "اسم المؤلف مطلوب"),
  investigator: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  coverPath: z.string().optional().nullable(),
  scienceId: z.number().int().positive().optional().nullable(),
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

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const list = await db.query.books.findMany({
    orderBy: [desc(books.createdAt)],
    with: {
      science: true,
      volumes: true,
      supplements: true,
      nodeBooks: { with: { node: true } },
    },
  });
  return NextResponse.json({ books: list });
}

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  try {
    const body = await request.json();
    const parsed = createBookSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    let slug = slugifyArabic(d.slug?.trim() || d.title);
    const exists = await db
      .select({ id: books.id })
      .from(books)
      .where(eq(books.slug, slug))
      .limit(1);
    if (exists.length > 0) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const [created] = await db
      .insert(books)
      .values({
        slug,
        title: d.title.trim(),
        subtitle: d.subtitle?.trim() || null,
        author: d.author.trim(),
        investigator: d.investigator?.trim() || null,
        description: d.description?.trim() || null,
        coverPath: d.coverPath || null,
        scienceId: d.scienceId ?? null,
        telegramUrl: d.telegramUrl?.trim() || null,
        translations: d.translations ?? {},
        normalizedTitle: normalizeArabic(d.title),
        normalizedAuthor: normalizeArabic(d.author),
        isPublished: d.isPublished ?? true,
        isFeatured: d.isFeatured ?? false,
      })
      .returning();

    if (d.nodeIds && d.nodeIds.length > 0) {
      for (const nId of d.nodeIds) {
        await db
          .insert(nodeBooks)
          .values({ nodeId: nId, bookId: created.id })
          .onConflictDoNothing();
      }
    }

    return NextResponse.json({ book: created }, { status: 201 });
  } catch (err) {
    console.error("Create book error:", err);
    return NextResponse.json({ error: "تعذر إنشاء الكتاب" }, { status: 500 });
  }
}
