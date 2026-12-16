import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  bookVolumes,
  books,
  quizQuestions,
  reviewNotes,
  reviewerAssignments,
  scholars,
  studyChapters,
  studyTopics,
  users,
  type QuizQuestionPayload,
} from "@/db/schema";
import type { StudyContent } from "@/lib/study-content";
import { getFileUrl } from "@/lib/files";
import type { ReviewStatus } from "@/lib/review";

/** Study content is generated and reviewed in Arabic first. */
const REVIEW_LANGUAGE = "ar";

export interface BookReviewProgress {
  bookId: number;
  slug: string;
  title: string;
  author: string;
  total: number;
  approved: number;
  needsFix: number;
  openNotes: number;
}

/** Per-book review counters for a list of books. */
export async function getReviewProgress(bookIds: number[]): Promise<BookReviewProgress[]> {
  if (bookIds.length === 0) return [];
  const bookRows = await db
    .select({ id: books.id, slug: books.slug, title: books.title, author: books.author })
    .from(books)
    .where(inArray(books.id, bookIds))
    .orderBy(asc(books.title));
  const counts = await db
    .select({
      bookId: studyTopics.bookId,
      total: sql<number>`count(*)::int`,
      approved: sql<number>`count(*) filter (where ${studyTopics.reviewStatus} = 'approved')::int`,
      needsFix: sql<number>`count(*) filter (where ${studyTopics.reviewStatus} = 'needs_fix')::int`,
    })
    .from(studyTopics)
    .where(and(inArray(studyTopics.bookId, bookIds), eq(studyTopics.language, REVIEW_LANGUAGE)))
    .groupBy(studyTopics.bookId);
  const notes = await db
    .select({ bookId: reviewNotes.bookId, open: sql<number>`count(*)::int` })
    .from(reviewNotes)
    .where(and(inArray(reviewNotes.bookId, bookIds), eq(reviewNotes.status, "open")))
    .groupBy(reviewNotes.bookId);
  const countMap = new Map(counts.map((c) => [c.bookId, c]));
  const noteMap = new Map(notes.map((n) => [n.bookId, n.open]));
  return bookRows.map((b) => ({
    bookId: b.id,
    slug: b.slug,
    title: b.title,
    author: b.author,
    total: countMap.get(b.id)?.total ?? 0,
    approved: countMap.get(b.id)?.approved ?? 0,
    needsFix: countMap.get(b.id)?.needsFix ?? 0,
    openNotes: noteMap.get(b.id) ?? 0,
  }));
}

export async function getAssignedBookIds(userId: number): Promise<number[]> {
  const rows = await db
    .select({ bookId: reviewerAssignments.bookId })
    .from(reviewerAssignments)
    .where(eq(reviewerAssignments.userId, userId));
  return rows.map((r) => r.bookId);
}

export interface ReviewQuestion {
  id: number;
  type: string;
  difficulty: string;
  question: string;
  payload: QuizQuestionPayload;
  explanation: string | null;
}

export interface ReviewNoteView {
  id: number;
  topicId: number;
  questionId: number | null;
  source: string;
  quote: string | null;
  body: string;
  status: string;
  authorName: string | null;
  createdAt: string;
}

export interface ReviewTopic {
  id: number;
  title: string;
  pageStart: number | null;
  pageEnd: number | null;
  originalText: string | null;
  summary: string | null;
  explanation: string;
  keyPoints: string[];
  terms: Array<{ term: string; definition: string }>;
  content: StudyContent | null;
  reviewStatus: ReviewStatus;
  reviewedByName: string | null;
  reviewedAt: string | null;
  questions: ReviewQuestion[];
}

export interface ReviewChapter {
  id: number;
  title: string;
  volumeNumber: number | null;
  topics: ReviewTopic[];
  examQuestions: ReviewQuestion[];
}

export interface BookReviewData {
  book: { id: number; slug: string; title: string; author: string };
  volumes: Array<{ volumeNumber: number; title: string; pdfUrl: string | null }>;
  chapters: ReviewChapter[];
  notes: ReviewNoteView[];
}

export async function getBookReviewData(bookId: number): Promise<BookReviewData | null> {
  const [book] = await db
    .select({ id: books.id, slug: books.slug, title: books.title, author: books.author })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);
  if (!book) return null;

  const volumes = await db
    .select({ volumeNumber: bookVolumes.volumeNumber, title: bookVolumes.title, pdfPath: bookVolumes.pdfPath })
    .from(bookVolumes)
    .where(eq(bookVolumes.bookId, bookId))
    .orderBy(asc(bookVolumes.volumeNumber));
  const chapters = await db
    .select()
    .from(studyChapters)
    .where(and(eq(studyChapters.bookId, bookId), eq(studyChapters.language, REVIEW_LANGUAGE)))
    .orderBy(asc(studyChapters.sortOrder), asc(studyChapters.id));
  const topics = await db
    .select()
    .from(studyTopics)
    .where(and(eq(studyTopics.bookId, bookId), eq(studyTopics.language, REVIEW_LANGUAGE)))
    .orderBy(asc(studyTopics.sortOrder), asc(studyTopics.id));
  const questions = await db
    .select()
    .from(quizQuestions)
    .where(and(eq(quizQuestions.bookId, bookId), eq(quizQuestions.language, REVIEW_LANGUAGE)))
    .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.id));
  const notes = await db
    .select({
      id: reviewNotes.id,
      topicId: reviewNotes.topicId,
      questionId: reviewNotes.questionId,
      source: reviewNotes.source,
      quote: reviewNotes.quote,
      body: reviewNotes.body,
      status: reviewNotes.status,
      authorName: users.name,
      createdAt: reviewNotes.createdAt,
    })
    .from(reviewNotes)
    .leftJoin(users, eq(reviewNotes.authorId, users.id))
    .where(eq(reviewNotes.bookId, bookId))
    .orderBy(asc(reviewNotes.createdAt));

  const reviewerIds = [...new Set(topics.map((t) => t.reviewedBy).filter((v): v is number => v !== null))];
  const reviewerNames = new Map<number, string>();
  if (reviewerIds.length) {
    const rows = await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, reviewerIds));
    for (const r of rows) reviewerNames.set(r.id, r.name);
  }

  const toQuestion = (q: (typeof questions)[number]): ReviewQuestion => ({
    id: q.id,
    type: q.type,
    difficulty: q.difficulty,
    question: q.question,
    payload: q.payload,
    explanation: q.explanation,
  });

  return {
    book,
    volumes: volumes.map((v) => ({ volumeNumber: v.volumeNumber, title: v.title, pdfUrl: getFileUrl(v.pdfPath) })),
    chapters: chapters.map((ch) => ({
      id: ch.id,
      title: ch.title,
      volumeNumber: ch.volumeNumber,
      topics: topics
        .filter((t) => t.chapterId === ch.id)
        .map((t) => ({
          id: t.id,
          title: t.title,
          pageStart: t.pageStart,
          pageEnd: t.pageEnd,
          originalText: t.originalText,
          summary: t.summary,
          explanation: t.explanation,
          keyPoints: t.keyPoints ?? [],
          terms: t.terms ?? [],
          content: t.studyContent ?? null,
          reviewStatus: (t.reviewStatus as ReviewStatus) ?? "pending",
          reviewedByName: t.reviewedBy ? reviewerNames.get(t.reviewedBy) ?? null : null,
          reviewedAt: t.reviewedAt ? t.reviewedAt.toISOString() : null,
          questions: questions.filter((q) => q.scope === "topic" && q.topicId === t.id).map(toQuestion),
        })),
      examQuestions: questions.filter((q) => q.scope === "chapter" && q.chapterId === ch.id).map(toQuestion),
    })),
    notes: notes.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
  };
}

export interface PublicReviewer {
  name: string;
  scholarSlug: string | null;
}

export interface PublicReviewInfo {
  total: number;
  approved: number;
  /** Teachers who approved topics (or, while none has, the assigned ones). */
  reviewers: PublicReviewer[];
  /** Topic key → reviewer name ("" when approved by staff), for approved topics. */
  approvedByKey: Map<string, string>;
  approvedIds: Map<number, string>;
}

/** Public, read-only view of a book's teacher review for the book page. */
export async function getPublicReviewInfo(bookId: number): Promise<PublicReviewInfo> {
  const topics = await db
    .select({ id: studyTopics.id, key: studyTopics.key, status: studyTopics.reviewStatus, reviewedBy: studyTopics.reviewedBy })
    .from(studyTopics)
    .where(and(eq(studyTopics.bookId, bookId), eq(studyTopics.language, REVIEW_LANGUAGE)));
  const approvedTopics = topics.filter((t) => t.status === "approved");

  const assigned = await db
    .select({ userId: reviewerAssignments.userId })
    .from(reviewerAssignments)
    .where(eq(reviewerAssignments.bookId, bookId));
  const ids = [...new Set([...approvedTopics.map((t) => t.reviewedBy), ...assigned.map((a) => a.userId)])].filter(
    (v): v is number => v !== null
  );
  const people = new Map<number, PublicReviewer & { isReviewer: boolean }>();
  if (ids.length) {
    const rows = await db
      .select({ id: users.id, name: users.name, role: users.role, scholarName: scholars.name, scholarSlug: scholars.slug })
      .from(users)
      .leftJoin(scholars, eq(users.scholarId, scholars.id))
      .where(inArray(users.id, ids));
    for (const r of rows) {
      people.set(r.id, { name: r.scholarName ?? r.name, scholarSlug: r.scholarSlug, isReviewer: r.role === "reviewer" });
    }
  }
  // Only teachers' names are shown publicly; staff approvals count but stay anonymous.
  const nameOf = (id: number | null) => {
    const p = id ? people.get(id) : undefined;
    return p?.isReviewer ? p.name : "";
  };
  const pick = (userIds: Array<number | null>) => {
    const seen = new Set<number>();
    const out: PublicReviewer[] = [];
    for (const id of userIds) {
      const p = id ? people.get(id) : undefined;
      if (!id || !p?.isReviewer || seen.has(id)) continue;
      seen.add(id);
      out.push({ name: p.name, scholarSlug: p.scholarSlug });
    }
    return out;
  };
  const approvers = pick(approvedTopics.map((t) => t.reviewedBy));
  const approvedByKey = new Map<string, string>();
  const approvedIds = new Map<number, string>();
  for (const t of approvedTopics) {
    approvedIds.set(t.id, nameOf(t.reviewedBy));
    if (t.key) approvedByKey.set(t.key, nameOf(t.reviewedBy));
  }
  return {
    total: topics.length,
    approved: approvedTopics.length,
    reviewers: approvers.length ? approvers : pick(assigned.map((a) => a.userId)),
    approvedByKey,
    approvedIds,
  };
}
