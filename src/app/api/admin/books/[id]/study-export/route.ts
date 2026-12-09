import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  books,
  quizQuestions,
  studyChapters,
  studyTopics,
  type QuizQuestion,
} from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { isLocale } from "@/lib/i18n";

function serializeQuestion(q: QuizQuestion) {
  if (q.type === "mcq" && "options" in q.payload) {
    return {
      type: "mcq",
      difficulty: q.difficulty,
      question: q.question,
      options: q.payload.options,
      correct_index: q.payload.correctIndex,
      explanation: q.explanation ?? "",
    };
  }
  if (q.type === "true_false" && "correctAnswer" in q.payload) {
    return {
      type: "true_false",
      difficulty: q.difficulty,
      question: q.question,
      correct_answer: q.payload.correctAnswer,
      explanation: q.explanation ?? "",
    };
  }
  if (q.type === "fill_blank" && "blanks" in q.payload) {
    return {
      type: "fill_blank",
      difficulty: q.difficulty,
      question: q.question,
      blanks: q.payload.blanks,
      explanation: q.explanation ?? "",
    };
  }
  if (q.type === "short_answer" && "acceptedAnswers" in q.payload) {
    return {
      type: "short_answer",
      difficulty: q.difficulty,
      question: q.question,
      accepted_answers: q.payload.acceptedAnswers,
      explanation: q.explanation ?? "",
    };
  }
  return null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  const langParam = request.nextUrl.searchParams.get("language");
  const lang = isLocale(langParam) ? langParam : "ar";

  const [book] = await db
    .select()
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);
  if (!book) {
    return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
  }

  const [chapters, topics, questions] = await Promise.all([
    db
      .select()
      .from(studyChapters)
      .where(
        and(eq(studyChapters.bookId, bookId), eq(studyChapters.language, lang))
      )
      .orderBy(asc(studyChapters.sortOrder), asc(studyChapters.id)),
    db
      .select()
      .from(studyTopics)
      .where(
        and(eq(studyTopics.bookId, bookId), eq(studyTopics.language, lang))
      )
      .orderBy(asc(studyTopics.sortOrder), asc(studyTopics.id)),
    db
      .select()
      .from(quizQuestions)
      .where(
        and(eq(quizQuestions.bookId, bookId), eq(quizQuestions.language, lang))
      )
      .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.id)),
  ]);

  const overview =
    lang === "ar"
      ? book.studyOverview ?? ""
      : book.translations?.[lang]?.studyOverview ?? book.studyOverview ?? "";

  const exportObj = {
    schema_version: "riwaq-study-v1",
    language: lang,
    volume_number: chapters[0]?.volumeNumber ?? 1,
    overview,
    chapters: chapters.map((ch, ci) => ({
      order: ci + 1,
      title: ch.title,
      summary: ch.summary ?? "",
      page_start: ch.pageStart ?? undefined,
      topics: topics
        .filter((t) => t.chapterId === ch.id)
        .map((t, ti) => ({
          order: ti + 1,
          title: t.title,
          page_start: t.pageStart ?? undefined,
          page_end: t.pageEnd ?? undefined,
          original_text: t.originalText ?? undefined,
          summary: t.summary ?? "",
          explanation: t.explanation,
          key_points: t.keyPoints ?? [],
          terms: t.terms ?? [],
          questions: questions
            .filter((q) => q.scope === "topic" && q.topicId === t.id)
            .map(serializeQuestion)
            .filter(Boolean),
        })),
      exam_questions: questions
        .filter((q) => q.scope === "chapter" && q.chapterId === ch.id)
        .map(serializeQuestion)
        .filter(Boolean),
    })),
    book_exam_questions: questions
      .filter((q) => q.scope === "book")
      .map(serializeQuestion)
      .filter(Boolean),
  };

  return new NextResponse(JSON.stringify(exportObj, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(
        `${book.slug}-study-${lang}.json`
      )}`,
    },
  });
}
