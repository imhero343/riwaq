import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { books, quizQuestions, studyChapters } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { parseRiwaqStudyJson } from "@/lib/study-schema";
import { importStudyPackageToBook } from "@/lib/study-import";
import { isLocale } from "@/lib/i18n";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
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
    const jsonText = typeof body.jsonText === "string" ? body.jsonText : "";
    const mode = body.mode === "replace" ? "replace" : "append";
    const language = isLocale(body.language) ? body.language : undefined;

    if (!jsonText.trim()) {
      return NextResponse.json({ error: "ملف JSON فارغ" }, { status: 400 });
    }

    const parsed = parseRiwaqStudyJson(jsonText);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const stats = await importStudyPackageToBook(
      bookId,
      parsed.data,
      mode,
      language
    );
    return NextResponse.json({
      ok: true,
      mode,
      stats,
      summary: parsed.summary,
    });
  } catch (err) {
    console.error("Study import error:", err);
    return NextResponse.json(
      { error: "تعذر استيراد ملف وضع الدراسة" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
  }

  const langParam = request.nextUrl.searchParams.get("language");
  const targetLang = isLocale(langParam) ? langParam : null;

  if (targetLang) {
    await db
      .delete(quizQuestions)
      .where(
        and(
          eq(quizQuestions.bookId, bookId),
          eq(quizQuestions.language, targetLang)
        )
      );
    await db
      .delete(studyChapters)
      .where(
        and(
          eq(studyChapters.bookId, bookId),
          eq(studyChapters.language, targetLang)
        )
      );
    if (targetLang === "ar") {
      await db
        .update(books)
        .set({ studyOverview: null, updatedAt: new Date() })
        .where(eq(books.id, bookId));
    }
  } else {
    await db.delete(quizQuestions).where(eq(quizQuestions.bookId, bookId));
    await db.delete(studyChapters).where(eq(studyChapters.bookId, bookId));
    await db
      .update(books)
      .set({ studyOverview: null, updatedAt: new Date() })
      .where(eq(books.id, bookId));
  }

  return NextResponse.json({ ok: true });
}
