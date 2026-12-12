import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { books, bookTeachers, scholars } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { normalizeArabic } from "@/lib/arabic";
import { slugifyScholarName } from "@/lib/scholars";

const createTeacherSchema = z.object({
  scholarId: z.number().int().positive().optional().nullable(),
  name: z.string().trim().min(2, "يرجى إدخال اسم الأستاذ (حرفين على الأقل)"),
  title: z.string().trim().optional().nullable(),
  bio: z.string().trim().optional().nullable(),
  playlistUrl: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف كتاب غير صالح" }, { status: 400 });
  }

  const teachers = await db
    .select()
    .from(bookTeachers)
    .where(eq(bookTeachers.bookId, bookId))
    .orderBy(asc(bookTeachers.sortOrder), asc(bookTeachers.id));

  return NextResponse.json({ teachers });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف كتاب غير صالح" }, { status: 400 });
  }

  const [existingBook] = await db
    .select({ id: books.id })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);
  if (!existingBook) {
    return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = createTeacherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الأستاذ غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const existingBookTeachers = await db
      .select()
      .from(bookTeachers)
      .where(eq(bookTeachers.bookId, bookId));
    const existingCount = existingBookTeachers.length;

    // Resolve or auto-create unified scholar profile so teacher immediately appears in /scholars!
    let resolvedScholarId: number | null = d.scholarId ?? null;
    if (resolvedScholarId) {
      const [sc] = await db
        .select({ id: scholars.id, role: scholars.role })
        .from(scholars)
        .where(eq(scholars.id, resolvedScholarId))
        .limit(1);
      if (!sc) {
        resolvedScholarId = null;
      } else if (sc.role === "author") {
        await db
          .update(scholars)
          .set({ role: "both", updatedAt: new Date() })
          .where(eq(scholars.id, sc.id));
      }
    }

    const normName = normalizeArabic(d.name);

    if (!resolvedScholarId) {
      const [matched] = await db
        .select({ id: scholars.id, role: scholars.role })
        .from(scholars)
        .where(eq(scholars.normalizedName, normName))
        .limit(1);

      if (matched) {
        resolvedScholarId = matched.id;
        if (matched.role === "author") {
          await db
            .update(scholars)
            .set({ role: "both", updatedAt: new Date() })
            .where(eq(scholars.id, matched.id));
        }
      } else {
        const baseSlug = slugifyScholarName(d.name);
        let finalSlug = baseSlug;
        let suffix = 2;
        while (true) {
          const [hit] = await db
            .select({ id: scholars.id })
            .from(scholars)
            .where(eq(scholars.slug, finalSlug))
            .limit(1);
          if (!hit) break;
          finalSlug = `${baseSlug}-${suffix++}`;
        }
        const [newScholar] = await db
          .insert(scholars)
          .values({
            slug: finalSlug,
            name: d.name,
            role: "teacher",
            title: d.title || null,
            bio: d.bio || null,
            youtubeUrl: d.playlistUrl || null,
            normalizedName: normName,
          })
          .returning({ id: scholars.id });
        resolvedScholarId = newScholar?.id ?? null;
      }
    }

    // Prevent duplicate teacher link on the same book
    const alreadyOnBook = existingBookTeachers.find(
      (t) =>
        (resolvedScholarId !== null && t.scholarId === resolvedScholarId) ||
        normalizeArabic(t.name) === normName
    );
    if (alreadyOnBook) {
      if (resolvedScholarId && !alreadyOnBook.scholarId) {
        const [linked] = await db
          .update(bookTeachers)
          .set({ scholarId: resolvedScholarId })
          .where(eq(bookTeachers.id, alreadyOnBook.id))
          .returning();
        return NextResponse.json(
          { teacher: linked ?? alreadyOnBook, alreadyLinked: true },
          { status: 200 }
        );
      }
      return NextResponse.json(
        { teacher: alreadyOnBook, alreadyLinked: true },
        { status: 200 }
      );
    }

    const [teacher] = await db
      .insert(bookTeachers)
      .values({
        bookId,
        scholarId: resolvedScholarId,
        name: d.name,
        title: d.title || null,
        bio: d.bio || null,
        playlistUrl: d.playlistUrl || null,
        sortOrder: d.sortOrder ?? existingCount,
      })
      .returning();

    return NextResponse.json({ teacher }, { status: 201 });
  } catch (err) {
    console.error("Create teacher error:", err);
    return NextResponse.json({ error: "فشل إضافة الأستاذ" }, { status: 500 });
  }
}
