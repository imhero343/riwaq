import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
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
  type StudyQuestionInput,
} from "./study-schema";

type Lang = "ar" | "fa" | "en";
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface StudyImportStats {
  language: Lang;
  chaptersAdded: number;
  topicsAdded: number;
  questionsAdded: number;
  /** Rows that already existed and were updated in place (ids kept). */
  updated: number;
  /** Rows inserted for the first time. */
  inserted: number;
  /** Rows dropped because the package no longer contains them. */
  removed: number;
  /** Locked (edited / reviewed) rows whose content was left untouched. */
  lockedKept: number;
}

/**
 * Import a study package into a book.
 *
 * - "replace" (used by deploy syncs and the admin "replace" option) now SYNCS:
 *   every chapter / topic / question has a stable `key` (c2, c2-t3, c2-t3-q1 …),
 *   existing rows are updated in place so their ids — and with them student
 *   progress, lecture links and reviews — survive. Locked rows keep their content.
 *   Rows missing from the package are removed unless locked.
 * - "append" adds the package as new chapters after the existing ones.
 */
export async function importStudyPackageToBook(
  bookId: number,
  pkg: RiwaqStudyPackage,
  mode: "append" | "replace",
  languageOverride?: Lang
): Promise<StudyImportStats> {
  const lang: Lang = languageOverride ?? pkg.language ?? "ar";

  return db.transaction(async (tx) => {
    await saveOverview(tx, bookId, lang, pkg.overview);

    const stats: StudyImportStats = {
      language: lang,
      chaptersAdded: 0,
      topicsAdded: 0,
      questionsAdded: 0,
      updated: 0,
      inserted: 0,
      removed: 0,
      lockedKept: 0,
    };

    let keyPrefix = "";
    let chapterOffset = 0;
    if (mode === "append") {
      keyPrefix = `a${Date.now().toString(36)}-`;
      const [last] = await tx
        .select({ sortOrder: studyChapters.sortOrder })
        .from(studyChapters)
        .where(and(eq(studyChapters.bookId, bookId), eq(studyChapters.language, lang)))
        .orderBy(desc(studyChapters.sortOrder))
        .limit(1);
      chapterOffset = last?.sortOrder ?? 0;
    } else {
      await assignMissingKeys(tx, bookId, lang);
    }

    // Existing rows by key
    // Sequential on purpose: a transaction uses a single connection.
    const chRows = await tx
        .select({ id: studyChapters.id, key: studyChapters.key })
        .from(studyChapters)
        .where(and(eq(studyChapters.bookId, bookId), eq(studyChapters.language, lang)));
    const tpRows = await tx
        .select({
          id: studyTopics.id,
          key: studyTopics.key,
          contentLocked: studyTopics.contentLocked,
        })
        .from(studyTopics)
        .where(and(eq(studyTopics.bookId, bookId), eq(studyTopics.language, lang)));
    const qRows = await tx
        .select({
          id: quizQuestions.id,
          key: quizQuestions.key,
          contentLocked: quizQuestions.contentLocked,
        })
        .from(quizQuestions)
        .where(and(eq(quizQuestions.bookId, bookId), eq(quizQuestions.language, lang)));
    const chByKey = new Map(chRows.filter((r) => r.key).map((r) => [r.key!, r]));
    const tpByKey = new Map(tpRows.filter((r) => r.key).map((r) => [r.key!, r]));
    const qByKey = new Map(qRows.filter((r) => r.key).map((r) => [r.key!, r]));

    const seenCh = new Set<number>();
    const seenTp = new Set<number>();
    const seenQ = new Set<number>();

    async function upsertQuestion(
      key: string,
      input: StudyQuestionInput,
      scope: "topic" | "chapter" | "book",
      chapterId: number | null,
      topicId: number | null,
      sortOrder: number
    ) {
      const q = normalizeQuestionForDb(input);
      const existing = qByKey.get(key);
      const content = {
        type: q.type,
        difficulty: q.difficulty,
        question: q.question,
        payload: q.payload,
        explanation: q.explanation,
      };
      if (existing) {
        seenQ.add(existing.id);
        if (existing.contentLocked) {
          stats.lockedKept++;
          await tx
            .update(quizQuestions)
            .set({ chapterId, topicId, scope, sortOrder })
            .where(eq(quizQuestions.id, existing.id));
        } else {
          stats.updated++;
          await tx
            .update(quizQuestions)
            .set({ ...content, chapterId, topicId, scope, sortOrder })
            .where(eq(quizQuestions.id, existing.id));
        }
      } else {
        stats.inserted++;
        const [row] = await tx
          .insert(quizQuestions)
          .values({ bookId, language: lang, key, scope, chapterId, topicId, sortOrder, ...content })
          .returning({ id: quizQuestions.id });
        seenQ.add(row.id);
      }
      stats.questionsAdded++;
    }

    for (let ci = 0; ci < pkg.chapters.length; ci++) {
      const ch = pkg.chapters[ci];
      const chKey = keyPrefix + (ch.key ?? `c${ci + 1}`);
      const chValues = {
        volumeNumber: ch.volume_number ?? pkg.volume_number ?? null,
        title: ch.title.trim(),
        summary: ch.summary?.trim() || null,
        pageStart: ch.page_start ?? null,
        sortOrder: chapterOffset + (ch.order ?? ci + 1),
      };
      let chapterId: number;
      const existingCh = chByKey.get(chKey);
      if (existingCh) {
        chapterId = existingCh.id;
        stats.updated++;
        await tx.update(studyChapters).set(chValues).where(eq(studyChapters.id, chapterId));
      } else {
        stats.inserted++;
        const [row] = await tx
          .insert(studyChapters)
          .values({ bookId, language: lang, key: chKey, ...chValues })
          .returning({ id: studyChapters.id });
        chapterId = row.id;
      }
      seenCh.add(chapterId);
      stats.chaptersAdded++;

      for (let ti = 0; ti < ch.topics.length; ti++) {
        const tp = ch.topics[ti];
        const tKey = tp.key ? keyPrefix + tp.key : `${chKey}-t${ti + 1}`;
        const sortOrder = tp.order ?? ti + 1;
        const content = {
          title: tp.title.trim(),
          pageStart: tp.page_start ?? null,
          pageEnd: tp.page_end ?? null,
          originalText: tp.original_text?.trim() || null,
          summary: tp.summary?.trim() || null,
          explanation: tp.explanation.trim(),
          keyPoints: tp.key_points ?? [],
          terms: tp.terms ?? [],
          studyContent: tp.content ?? null,
        };
        let topicId: number;
        const existingTp = tpByKey.get(tKey);
        if (existingTp) {
          topicId = existingTp.id;
          if (existingTp.contentLocked) {
            stats.lockedKept++;
            await tx
              .update(studyTopics)
              .set({ chapterId, sortOrder })
              .where(eq(studyTopics.id, topicId));
          } else {
            stats.updated++;
            await tx
              .update(studyTopics)
              .set({ ...content, chapterId, sortOrder })
              .where(eq(studyTopics.id, topicId));
          }
        } else {
          stats.inserted++;
          const [row] = await tx
            .insert(studyTopics)
            .values({ bookId, chapterId, language: lang, key: tKey, sortOrder, ...content })
            .returning({ id: studyTopics.id });
          topicId = row.id;
        }
        seenTp.add(topicId);
        stats.topicsAdded++;

        for (let qi = 0; qi < tp.questions.length; qi++) {
          await upsertQuestion(`${tKey}-q${qi + 1}`, tp.questions[qi], "topic", chapterId, topicId, qi + 1);
        }
      }

      for (let qi = 0; qi < ch.exam_questions.length; qi++) {
        await upsertQuestion(`${chKey}-exam-q${qi + 1}`, ch.exam_questions[qi], "chapter", chapterId, null, qi + 1);
      }
    }

    for (let qi = 0; qi < pkg.book_exam_questions.length; qi++) {
      await upsertQuestion(`${keyPrefix}book-q${qi + 1}`, pkg.book_exam_questions[qi], "book", null, null, qi + 1);
    }

    if (mode === "replace") {
      // Remove what the package no longer contains — but never locked content.
      const staleQ = qRows.filter((r) => !seenQ.has(r.id) && !r.contentLocked).map((r) => r.id);
      const staleTp = tpRows.filter((r) => !seenTp.has(r.id) && !r.contentLocked).map((r) => r.id);
      if (staleQ.length) await tx.delete(quizQuestions).where(inArray(quizQuestions.id, staleQ));
      if (staleTp.length) await tx.delete(studyTopics).where(inArray(studyTopics.id, staleTp));

      const lockedTopicChapters = new Set(
        (
          await tx
            .select({ chapterId: studyTopics.chapterId })
            .from(studyTopics)
            .where(
              and(
                eq(studyTopics.bookId, bookId),
                eq(studyTopics.language, lang),
                eq(studyTopics.contentLocked, true)
              )
            )
        ).map((r) => r.chapterId)
      );
      const staleCh = chRows
        .filter((r) => !seenCh.has(r.id) && !lockedTopicChapters.has(r.id))
        .map((r) => r.id);
      if (staleCh.length) await tx.delete(studyChapters).where(inArray(studyChapters.id, staleCh));

      stats.removed = staleQ.length + staleTp.length + staleCh.length;
      const lockedOrphans =
        qRows.filter((r) => !seenQ.has(r.id) && r.contentLocked).length +
        tpRows.filter((r) => !seenTp.has(r.id) && r.contentLocked).length;
      if (lockedOrphans > 0) {
        console.warn(
          `[study-import] book ${bookId} (${lang}): kept ${lockedOrphans} locked row(s) that the package no longer contains`
        );
      }
    }

    return stats;
  });
}

async function saveOverview(tx: Tx, bookId: number, lang: Lang, overview?: string | null) {
  const text = overview?.trim();
  if (!text) return;
  if (lang === "ar") {
    await tx.update(books).set({ studyOverview: text, updatedAt: new Date() }).where(eq(books.id, bookId));
    return;
  }
  const [existing] = await tx
    .select({ translations: books.translations })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);
  const next: BookTranslationMap = {
    ...(existing?.translations ?? {}),
    [lang]: { ...(existing?.translations?.[lang] ?? {}), studyOverview: text },
  };
  await tx.update(books).set({ translations: next, updatedAt: new Date() }).where(eq(books.id, bookId));
}

/**
 * One-time backfill for rows imported before keys existed: give them the same
 * positional keys a fresh import would, so the next sync updates them in place.
 */
async function assignMissingKeys(tx: Tx, bookId: number, lang: Lang) {
  const missing = await tx
    .select({ id: studyChapters.id })
    .from(studyChapters)
    .where(and(eq(studyChapters.bookId, bookId), eq(studyChapters.language, lang), isNull(studyChapters.key)))
    .limit(1);
  const [missingTp] = await tx
    .select({ id: studyTopics.id })
    .from(studyTopics)
    .where(and(eq(studyTopics.bookId, bookId), eq(studyTopics.language, lang), isNull(studyTopics.key)))
    .limit(1);
  const [missingQ] = await tx
    .select({ id: quizQuestions.id })
    .from(quizQuestions)
    .where(and(eq(quizQuestions.bookId, bookId), eq(quizQuestions.language, lang), isNull(quizQuestions.key)))
    .limit(1);
  if (missing.length === 0 && !missingTp && !missingQ) return;

  const chapters = await tx
    .select({ id: studyChapters.id, key: studyChapters.key })
    .from(studyChapters)
    .where(and(eq(studyChapters.bookId, bookId), eq(studyChapters.language, lang)))
    .orderBy(asc(studyChapters.sortOrder), asc(studyChapters.id));
  const topics = await tx
    .select({ id: studyTopics.id, key: studyTopics.key, chapterId: studyTopics.chapterId })
    .from(studyTopics)
    .where(and(eq(studyTopics.bookId, bookId), eq(studyTopics.language, lang)))
    .orderBy(asc(studyTopics.sortOrder), asc(studyTopics.id));
  const questions = await tx
    .select({
      id: quizQuestions.id,
      key: quizQuestions.key,
      scope: quizQuestions.scope,
      chapterId: quizQuestions.chapterId,
      topicId: quizQuestions.topicId,
    })
    .from(quizQuestions)
    .where(and(eq(quizQuestions.bookId, bookId), eq(quizQuestions.language, lang)))
    .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.id));

  const used = new Set<string>(
    [...chapters, ...topics, ...questions].map((r) => r.key).filter((k): k is string => Boolean(k))
  );
  const chKeyById = new Map<number, string>();
  const tpKeyById = new Map<number, string>();

  async function setKey(table: "ch" | "tp" | "q", id: number, key: string) {
    if (used.has(key)) return false;
    used.add(key);
    if (table === "ch") await tx.update(studyChapters).set({ key }).where(eq(studyChapters.id, id));
    if (table === "tp") await tx.update(studyTopics).set({ key }).where(eq(studyTopics.id, id));
    if (table === "q") await tx.update(quizQuestions).set({ key }).where(eq(quizQuestions.id, id));
    return true;
  }

  for (let i = 0; i < chapters.length; i++) {
    const c = chapters[i];
    const key = c.key ?? `c${i + 1}`;
    if (!c.key) await setKey("ch", c.id, key);
    chKeyById.set(c.id, key);
  }
  for (const c of chapters) {
    const inChapter = topics.filter((t) => t.chapterId === c.id);
    for (let i = 0; i < inChapter.length; i++) {
      const t = inChapter[i];
      const key = t.key ?? `${chKeyById.get(c.id)}-t${i + 1}`;
      if (!t.key) await setKey("tp", t.id, key);
      tpKeyById.set(t.id, key);
    }
  }
  const counters = new Map<string, number>();
  for (const q of questions) {
    if (q.key) continue;
    let base: string | null = null;
    if (q.scope === "topic" && q.topicId && tpKeyById.has(q.topicId)) base = `${tpKeyById.get(q.topicId)}-q`;
    else if (q.scope === "chapter" && q.chapterId && chKeyById.has(q.chapterId))
      base = `${chKeyById.get(q.chapterId)}-exam-q`;
    else if (q.scope === "book") base = "book-q";
    if (!base) continue;
    const n = (counters.get(base) ?? 0) + 1;
    counters.set(base, n);
    await setKey("q", q.id, `${base}${n}`);
  }
}
