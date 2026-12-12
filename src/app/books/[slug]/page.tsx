import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowLeft, ArrowRight, BookOpen, GitBranch, User } from "lucide-react";
import { db } from "@/db";
import {
  books,
  bookTeachers,
  curriculumNodes,
  lessonAudios,
  lessonVideos,
  quizQuestions,
  studyChapters,
  studyTopics,
} from "@/db/schema";
import type { BookTeacherView, LessonVideoView, VideoSourceType } from "@/lib/video";
import type { LessonAudioView } from "@/lib/audio";
import { getFileUrl } from "@/lib/files";
import { getNodeAncestors } from "@/lib/tree";
import { getServerLocale } from "@/lib/i18n-server";
import {
  getLocaleDir,
  isLocale,
  localizeBook,
  localizeNode,
  localizeScience,
  MESSAGES,
  type Locale,
} from "@/lib/i18n";
import { BookStudyWorkspace } from "@/components/book-study-workspace";
import type { StudyChapterView } from "@/components/study-mode-panel";
import type { StudyQuizQuestion } from "@/components/quiz-runner";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [locale, rawBook] = await Promise.all([
    getServerLocale(),
    db.query.books.findFirst({
      where: eq(books.slug, decodeURIComponent(slug)),
    }),
  ]);
  if (!rawBook) return {};
  const book = localizeBook(rawBook, locale);
  return {
    title: book.title,
    description: book.description ?? undefined,
  };
}

export default async function BookDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [locale, rawBook, rawNodes] = await Promise.all([
    getServerLocale(),
    db.query.books.findFirst({
      where: eq(books.slug, decodeURIComponent(slug)),
      with: {
        science: true,
        authorScholar: true,
        volumes: true,
        supplements: true,
        nodeBooks: true,
      },
    }),
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
  ]);

  if (!rawBook) notFound();

  const t = MESSAGES[locale];
  const isRtl = getLocaleDir(locale) === "rtl";
  const book = localizeBook(rawBook, locale);
  const science = rawBook.science
    ? localizeScience(rawBook.science, locale)
    : null;
  const allNodes = rawNodes.map((n) => localizeNode(n, locale));

  const [
    allChaptersRows,
    allTopicsRows,
    allQuestionsRows,
    teachersRows,
    videosRows,
    audiosRows,
  ] = await Promise.all([
    db
      .select()
      .from(studyChapters)
      .where(eq(studyChapters.bookId, rawBook.id))
      .orderBy(asc(studyChapters.sortOrder), asc(studyChapters.id)),
    db
      .select()
      .from(studyTopics)
      .where(eq(studyTopics.bookId, rawBook.id))
      .orderBy(asc(studyTopics.sortOrder), asc(studyTopics.id)),
    db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.bookId, rawBook.id))
      .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.id)),
    db
      .select()
      .from(bookTeachers)
      .where(eq(bookTeachers.bookId, rawBook.id))
      .orderBy(asc(bookTeachers.sortOrder), asc(bookTeachers.id)),
    db
      .select()
      .from(lessonVideos)
      .where(eq(lessonVideos.bookId, rawBook.id))
      .orderBy(
        asc(lessonVideos.sortOrder),
        asc(lessonVideos.startSeconds),
        asc(lessonVideos.id)
      ),
    db
      .select()
      .from(lessonAudios)
      .where(eq(lessonAudios.bookId, rawBook.id))
      .orderBy(
        asc(lessonAudios.sortOrder),
        asc(lessonAudios.startSeconds),
        asc(lessonAudios.id)
      ),
  ]);

  const teachersView: BookTeacherView[] = teachersRows.map((tr) => ({
    id: tr.id,
    bookId: tr.bookId,
    name: tr.name,
    title: tr.title,
    bio: tr.bio,
    playlistUrl: tr.playlistUrl,
    sortOrder: tr.sortOrder,
  }));

  const lessonVideosView: LessonVideoView[] = videosRows.map((v) => ({
    id: v.id,
    bookId: v.bookId,
    teacherId: v.teacherId,
    chapterId: v.chapterId,
    topicId: v.topicId,
    title: v.title,
    sourceType: (v.sourceType === "direct" ? "direct" : "youtube") as VideoSourceType,
    videoUrl: v.videoUrl,
    youtubeId: v.youtubeId,
    downloadFilePath: v.downloadFilePath,
    downloadFileSizeBytes: v.downloadFileSizeBytes,
    startSeconds: v.startSeconds,
    endSeconds: v.endSeconds,
    durationSeconds: v.durationSeconds,
    notes: v.notes,
    sortOrder: v.sortOrder,
  }));

  const lessonAudiosView: LessonAudioView[] = audiosRows.map((a) => ({
    id: a.id,
    bookId: a.bookId,
    teacherId: a.teacherId,
    chapterId: a.chapterId,
    topicId: a.topicId,
    title: a.title,
    filePath: a.filePath,
    fileSizeBytes: a.fileSizeBytes,
    mimeType: a.mimeType,
    startSeconds: a.startSeconds,
    endSeconds: a.endSeconds,
    durationSeconds: a.durationSeconds,
    notes: a.notes,
    sortOrder: a.sortOrder,
  }));

  // Pick study content matching user's active locale if imported; otherwise fall back to Arabic (or first available)
  const localeChapters = allChaptersRows.filter((c) => c.language === locale);
  const arChapters = allChaptersRows.filter((c) => c.language === "ar");
  const chaptersRows =
    localeChapters.length > 0
      ? localeChapters
      : arChapters.length > 0
      ? arChapters
      : allChaptersRows;

  const activeStudyLanguage: Locale =
    localeChapters.length > 0
      ? locale
      : arChapters.length > 0
      ? "ar"
      : isLocale(allChaptersRows[0]?.language)
      ? allChaptersRows[0].language
      : "ar";

  const chapterIdSet = new Set(chaptersRows.map((c) => c.id));
  const topicsRows = allTopicsRows.filter((tp) => chapterIdSet.has(tp.chapterId));
  const questionsRows = allQuestionsRows.filter(
    (q) =>
      q.language === activeStudyLanguage ||
      (q.chapterId !== null && chapterIdSet.has(q.chapterId))
  );

  const mapQuestion = (
    q: (typeof questionsRows)[number]
  ): StudyQuizQuestion => ({
    id: q.id,
    scope: q.scope,
    type: q.type as StudyQuizQuestion["type"],
    difficulty: q.difficulty,
    question: q.question,
    payload: q.payload,
    explanation: q.explanation,
  });

  const studyChaptersView: StudyChapterView[] = chaptersRows.map((ch) => ({
    id: ch.id,
    volumeNumber: ch.volumeNumber,
    title: ch.title,
    summary: ch.summary,
    pageStart: ch.pageStart,
    topics: topicsRows
      .filter((tp) => tp.chapterId === ch.id)
      .map((tp) => ({
        id: tp.id,
        chapterId: tp.chapterId,
        title: tp.title,
        pageStart: tp.pageStart,
        pageEnd: tp.pageEnd,
        originalText: tp.originalText,
        summary: tp.summary,
        explanation: tp.explanation,
        keyPoints: tp.keyPoints ?? [],
        terms: tp.terms ?? [],
        questions: questionsRows
          .filter((q) => q.scope === "topic" && q.topicId === tp.id)
          .map(mapQuestion),
      })),
    examQuestions: questionsRows
      .filter((q) => q.scope === "chapter" && q.chapterId === ch.id)
      .map(mapQuestion),
  }));

  const bookExamQuestionsView: StudyQuizQuestion[] = questionsRows
    .filter((q) => q.scope === "book" && q.language === activeStudyLanguage)
    .map(mapQuestion);

  const coverUrl = getFileUrl(book.coverPath);
  const treePaths = rawBook.nodeBooks.map((nb) => ({
    id: nb.id,
    term: nb.term,
    ancestors: getNodeAncestors(allNodes, nb.nodeId),
  }));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-[var(--gold-dark)]"
        >
          {isRtl ? (
            <ArrowRight className="w-3.5 h-3.5" />
          ) : (
            <ArrowLeft className="w-3.5 h-3.5" />
          )}
          <span>{t.nav.home}</span>
        </Link>
        {science && (
          <>
            <span>/</span>
            <Link
              href={`/sciences/${science.slug}`}
              className="hover:text-[var(--gold-dark)]"
            >
              {science.name}
            </Link>
          </>
        )}
      </div>

      <section className="riwaq-card p-4 sm:p-7">
        <div className="flex flex-row items-start gap-4 sm:gap-6">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={book.title}
              className="w-20 h-28 sm:w-32 sm:h-44 object-cover rounded-2xl sm:rounded-3xl border border-[var(--border-soft)] shrink-0 shadow-sm"
            />
          ) : (
            <div
              className="w-20 h-28 sm:w-32 sm:h-44 rounded-2xl sm:rounded-3xl flex flex-col items-center justify-center gap-1.5 sm:gap-2 shrink-0 border border-[var(--border-soft)] text-center p-2.5 sm:p-4"
              style={{
                background:
                  "linear-gradient(160deg, var(--navy) 0%, #143360 100%)",
              }}
            >
              <BookOpen className="w-6 h-6 sm:w-9 sm:h-9 text-[#D2BE8F]" />
              <span className="text-[10px] sm:text-xs font-bold text-white line-clamp-2">
                {book.title}
              </span>
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-2.5 sm:space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              {science && (
                <Link
                  href={`/sciences/${science.slug}`}
                  className="px-3 py-0.5 sm:px-3.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold text-white"
                  style={{ backgroundColor: "var(--gold)" }}
                >
                  {science.name}
                </Link>
              )}
            </div>

            <div>
              <h1 className="text-lg sm:text-3xl font-bold text-[var(--text-main)] leading-snug">
                {book.title}
              </h1>
              {book.subtitle && (
                <p className="text-xs sm:text-sm text-[var(--gold-dark)] mt-1">
                  {book.subtitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[var(--text-muted)] mt-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--gold)]" />
                  <span>{t.book.authorLabel}</span>
                  {rawBook.authorScholar ? (
                    <Link
                      href={`/scholars/${rawBook.authorScholar.slug}`}
                      className="font-semibold text-[var(--text-main)] hover:text-[var(--gold-dark)] underline decoration-[var(--gold)]/50 underline-offset-4 transition"
                    >
                      {book.author}
                    </Link>
                  ) : (
                    <span>{book.author}</span>
                  )}
                </span>
                {book.investigator && (
                  <span>
                    • {t.book.investigatorLabel} {book.investigator}
                  </span>
                )}
              </div>
            </div>

            {book.description && (
              <p className="hidden sm:block text-sm text-[var(--text-muted)] leading-relaxed max-w-3xl">
                {book.description}
              </p>
            )}
          </div>
        </div>

        {/* Description on mobile + Tree paths cleanly below */}
        {(book.description || treePaths.length > 0) && (
          <div className="mt-4 pt-3.5 border-t border-[var(--border-soft)] space-y-3">
            {book.description && (
              <p className="sm:hidden text-xs text-[var(--text-muted)] leading-relaxed">
                {book.description}
              </p>
            )}

            {treePaths.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>{t.book.treeLocationLabel}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 sm:gap-2">
                  {treePaths.map((tp) => {
                    const last = tp.ancestors[tp.ancestors.length - 1];
                    if (!last) return null;
                    return (
                      <Link
                        key={tp.id}
                        href={`/tree/${last.slug}`}
                        className="px-3 py-1 rounded-full text-[11px] sm:text-xs riwaq-pill hover:border-[var(--gold)] transition inline-flex items-center gap-1.5"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: "var(--gold-dot)" }}
                        />
                        <span className="font-medium text-[var(--text-main)]">
                          {tp.ancestors.map((a) => a.name).join(" › ")}
                        </span>
                        {tp.term && (
                          <span className="text-[var(--gold-dark)]">
                            ({tp.term})
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      <BookStudyWorkspace
        bookId={rawBook.id}
        bookSlug={rawBook.slug}
        bookTitle={book.title}
        bookTelegramUrl={book.telegramUrl}
        studyOverview={book.studyOverview}
        volumes={rawBook.volumes}
        supplements={rawBook.supplements}
        studyChapters={studyChaptersView}
        bookExamQuestions={bookExamQuestionsView}
        studyLanguage={activeStudyLanguage}
        teachers={teachersView}
        lessonVideos={lessonVideosView}
        lessonAudios={lessonAudiosView}
      />
    </div>
  );
}
