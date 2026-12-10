import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  books,
  quizQuestions,
  studyChapters,
  studyTopics,
  type BookTranslationMap,
} from "@/db/schema";
import {
  normalizeQuestionForDb,
  type RiwaqStudyPackage,
} from "./study-schema";

export async function importStudyPackageToBook(
  bookId: number,
  pkg: RiwaqStudyPackage,
  mode: "append" | "replace",
  languageOverride?: "ar" | "fa" | "en"
) {
  const targetLang = languageOverride ?? pkg.language ?? "ar";

  if (mode === "replace") {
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
  }

  if (pkg.overview?.trim()) {
    if (targetLang === "ar") {
      await db
        .update(books)
        .set({ studyOverview: pkg.overview.trim(), updatedAt: new Date() })
        .where(eq(books.id, bookId));
    } else {
      const [existingBook] = await db
        .select({ translations: books.translations })
        .from(books)
        .where(eq(books.id, bookId))
        .limit(1);
      const nextTranslations: BookTranslationMap = {
        ...(existingBook?.translations ?? {}),
        [targetLang]: {
          ...(existingBook?.translations?.[targetLang] ?? {}),
          studyOverview: pkg.overview.trim(),
        },
      };
      await db
        .update(books)
        .set({ translations: nextTranslations, updatedAt: new Date() })
        .where(eq(books.id, bookId));
    }
  }

  // Determine starting chapter sort order when appending within this language
  let chapterOffset = 0;
  if (mode === "append") {
    const lastChapter = await db
      .select({ sortOrder: studyChapters.sortOrder })
      .from(studyChapters)
      .where(
        and(
          eq(studyChapters.bookId, bookId),
          eq(studyChapters.language, targetLang)
        )
      )
      .orderBy(desc(studyChapters.sortOrder))
      .limit(1);
    chapterOffset = lastChapter[0]?.sortOrder ?? 0;
  }

  let chaptersAdded = 0;
  let topicsAdded = 0;
  let questionsAdded = 0;

  for (let ci = 0; ci < pkg.chapters.length; ci++) {
    const ch = pkg.chapters[ci];
    const [insertedChapter] = await db
      .insert(studyChapters)
      .values({
        bookId,
        language: targetLang,
        volumeNumber: ch.volume_number ?? pkg.volume_number ?? null,
        title: ch.title.trim(),
        summary: ch.summary?.trim() || null,
        pageStart: ch.page_start ?? null,
        sortOrder: chapterOffset + (ch.order ?? ci + 1),
      })
      .returning({ id: studyChapters.id });
    chaptersAdded++;

    for (let ti = 0; ti < ch.topics.length; ti++) {
      const tp = ch.topics[ti];
      const [insertedTopic] = await db
        .insert(studyTopics)
        .values({
          bookId,
          chapterId: insertedChapter.id,
          language: targetLang,
          title: tp.title.trim(),
          pageStart: tp.page_start ?? null,
          pageEnd: tp.page_end ?? null,
          originalText: tp.original_text?.trim() || null,
          summary: tp.summary?.trim() || null,
          explanation: tp.explanation.trim(),
          keyPoints: tp.key_points ?? [],
          terms: tp.terms ?? [],
          sortOrder: tp.order ?? ti + 1,
        })
        .returning({ id: studyTopics.id });
      topicsAdded++;

      for (let qi = 0; qi < tp.questions.length; qi++) {
        const q = normalizeQuestionForDb(tp.questions[qi]);
        await db.insert(quizQuestions).values({
          bookId,
          chapterId: insertedChapter.id,
          topicId: insertedTopic.id,
          language: targetLang,
          scope: "topic",
          type: q.type,
          difficulty: q.difficulty,
          question: q.question,
          payload: q.payload,
          explanation: q.explanation,
          sortOrder: qi + 1,
        });
        questionsAdded++;
      }
    }

    for (let qi = 0; qi < ch.exam_questions.length; qi++) {
      const q = normalizeQuestionForDb(ch.exam_questions[qi]);
      await db.insert(quizQuestions).values({
        bookId,
        chapterId: insertedChapter.id,
        topicId: null,
        language: targetLang,
        scope: "chapter",
        type: q.type,
        difficulty: q.difficulty,
        question: q.question,
        payload: q.payload,
        explanation: q.explanation,
        sortOrder: qi + 1,
      });
      questionsAdded++;
    }
  }

  for (let qi = 0; qi < pkg.book_exam_questions.length; qi++) {
    const q = normalizeQuestionForDb(pkg.book_exam_questions[qi]);
    await db.insert(quizQuestions).values({
      bookId,
      chapterId: null,
      topicId: null,
      language: targetLang,
      scope: "book",
      type: q.type,
      difficulty: q.difficulty,
      question: q.question,
      payload: q.payload,
      explanation: q.explanation,
      sortOrder: qi + 1,
    });
    questionsAdded++;
  }

  return { language: targetLang, chaptersAdded, topicsAdded, questionsAdded };
}
