import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ArrowRight, BookOpen, GitBranch, User } from "lucide-react";
import { db } from "@/db";
import {
  books,
  curriculumNodes,
  quizQuestions,
  studyChapters,
  studyTopics,
} from "@/db/schema";
import { getFileUrl } from "@/lib/files";
import { getNodeAncestors } from "@/lib/tree";
import { BookStudyWorkspace } from "@/components/book-study-workspace";
import type { StudyChapterView } from "@/components/study-mode-panel";
import type { StudyQuizQuestion } from "@/components/quiz-runner";

export const dynamic = "force-dynamic";

export default async function BookDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [book, allNodes] = await Promise.all([
    db.query.books.findFirst({
      where: eq(books.slug, decodeURIComponent(slug)),
      with: {
        science: true,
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

  if (!book) notFound();

  const [chaptersRows, topicsRows, questionsRows] = await Promise.all([
    db
      .select()
      .from(studyChapters)
      .where(eq(studyChapters.bookId, book.id))
      .orderBy(asc(studyChapters.sortOrder), asc(studyChapters.id)),
    db
      .select()
      .from(studyTopics)
      .where(eq(studyTopics.bookId, book.id))
      .orderBy(asc(studyTopics.sortOrder), asc(studyTopics.id)),
    db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.bookId, book.id))
      .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.id)),
  ]);

  const mapQuestion = (q: (typeof questionsRows)[number]): StudyQuizQuestion => ({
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
      .filter((t) => t.chapterId === ch.id)
      .map((t) => ({
        id: t.id,
        chapterId: t.chapterId,
        title: t.title,
        pageStart: t.pageStart,
        pageEnd: t.pageEnd,
        originalText: t.originalText,
        summary: t.summary,
        explanation: t.explanation,
        keyPoints: t.keyPoints ?? [],
        terms: t.terms ?? [],
        questions: questionsRows
          .filter((q) => q.scope === "topic" && q.topicId === t.id)
          .map(mapQuestion),
      })),
    examQuestions: questionsRows
      .filter((q) => q.scope === "chapter" && q.chapterId === ch.id)
      .map(mapQuestion),
  }));

  const bookExamQuestionsView: StudyQuizQuestion[] = questionsRows
    .filter((q) => q.scope === "book")
    .map(mapQuestion);

  const coverUrl = getFileUrl(book.coverPath);
  const treePaths = book.nodeBooks.map((nb) => ({
    id: nb.id,
    term: nb.term,
    ancestors: getNodeAncestors(allNodes, nb.nodeId),
  }));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-[var(--gold-dark)]"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>الرئيسية</span>
        </Link>
        {book.science && (
          <>
            <span>/</span>
            <Link
              href={`/sciences/${book.science.slug}`}
              className="hover:text-[var(--gold-dark)]"
            >
              {book.science.name}
            </Link>
          </>
        )}
      </div>

      <section className="riwaq-card p-6 sm:p-8">
        <div className="flex flex-col md:flex-row gap-6">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={book.title}
              className="w-36 h-48 object-cover rounded-3xl border border-[var(--border-soft)] shrink-0 shadow-sm"
            />
          ) : (
            <div
              className="w-32 h-44 rounded-3xl flex flex-col items-center justify-center gap-2 shrink-0 border border-[var(--border-soft)] text-center p-4"
              style={{
                background:
                  "linear-gradient(160deg, var(--navy) 0%, #143360 100%)",
              }}
            >
              <BookOpen className="w-9 h-9 text-[#D2BE8F]" />
              <span className="text-xs font-bold text-white line-clamp-2">
                {book.title}
              </span>
            </div>
          )}

          <div className="flex-1 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {book.science && (
                <Link
                  href={`/sciences/${book.science.slug}`}
                  className="px-3.5 py-1 rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: "var(--gold)" }}
                >
                  {book.science.name}
                </Link>
              )}
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-main)] leading-snug">
                {book.title}
              </h1>
              {book.subtitle && (
                <p className="text-sm text-[var(--gold-dark)] mt-1">
                  {book.subtitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-muted)] mt-2">
                <span className="inline-flex items-center gap-1.5">
                  <User className="w-4 h-4 text-[var(--gold)]" />
                  <span>المؤلف: {book.author}</span>
                </span>
                {book.investigator && (
                  <span>• التحقيق: {book.investigator}</span>
                )}
              </div>
            </div>

            {book.description && (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed max-w-3xl">
                {book.description}
              </p>
            )}

            {treePaths.length > 0 && (
              <div className="pt-2 space-y-2">
                <div className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                  <GitBranch className="w-4 h-4 text-[var(--gold)]" />
                  <span>موقع الكتاب في الشجرة الحوزوية:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {treePaths.map((tp) => {
                    const last = tp.ancestors[tp.ancestors.length - 1];
                    if (!last) return null;
                    return (
                      <Link
                        key={tp.id}
                        href={`/tree/${last.slug}`}
                        className="px-3.5 py-1.5 rounded-full text-xs riwaq-pill hover:border-[var(--gold)] transition inline-flex items-center gap-2"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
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
        </div>
      </section>

      <BookStudyWorkspace
        bookId={book.id}
        bookTitle={book.title}
        bookTelegramUrl={book.telegramUrl}
        studyOverview={book.studyOverview}
        volumes={book.volumes}
        supplements={book.supplements}
        studyChapters={studyChaptersView}
        bookExamQuestions={bookExamQuestionsView}
      />
    </div>
  );
}
