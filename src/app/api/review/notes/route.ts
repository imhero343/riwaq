import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { quizQuestions, reviewNotes, studyTopics } from "@/db/schema";
import { canReviewBook, getCurrentReviewer } from "@/lib/review";

const noteSchema = z.object({
  topicId: z.number().int().positive(),
  questionId: z.number().int().positive().nullable().optional(),
  quote: z.string().trim().max(2000).nullable().optional(),
  body: z.string().trim().min(2, "اكتب الملاحظة").max(5000),
});

/** A reviewer flags a problem in a topic's explanation or in one of its questions. */
export async function POST(request: NextRequest) {
  const user = await getCurrentReviewer();
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const parsed = noteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const { topicId, questionId, quote, body } = parsed.data;

  const [topic] = await db
    .select({ id: studyTopics.id, bookId: studyTopics.bookId, chapterId: studyTopics.chapterId })
    .from(studyTopics)
    .where(eq(studyTopics.id, topicId))
    .limit(1);
  if (!topic) return NextResponse.json({ error: "الموضوع غير موجود" }, { status: 404 });
  if (!(await canReviewBook(user, topic.bookId))) {
    return NextResponse.json({ error: "هذا الكتاب غير مسند إليك" }, { status: 403 });
  }
  if (questionId) {
    const [q] = await db
      .select({ bookId: quizQuestions.bookId })
      .from(quizQuestions)
      .where(eq(quizQuestions.id, questionId))
      .limit(1);
    if (!q || q.bookId !== topic.bookId) {
      return NextResponse.json({ error: "السؤال غير موجود" }, { status: 400 });
    }
  }

  const [note] = await db
    .insert(reviewNotes)
    .values({
      bookId: topic.bookId,
      topicId,
      questionId: questionId ?? null,
      authorId: user.id,
      source: "reviewer",
      quote: quote || null,
      body,
    })
    .returning({ id: reviewNotes.id });

  // A flagged topic can't stay approved.
  await db
    .update(studyTopics)
    .set({ reviewStatus: "needs_fix", reviewedBy: user.id, reviewedAt: new Date() })
    .where(eq(studyTopics.id, topicId));

  return NextResponse.json({ ok: true, id: note.id });
}
