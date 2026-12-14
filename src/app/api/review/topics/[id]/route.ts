import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { quizQuestions, studyTopics } from "@/db/schema";
import { canReviewBook, getCurrentReviewer, isReviewStatus } from "@/lib/review";

/** Set a topic's review status. Approving locks the topic and its questions. */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentReviewer();
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const topicId = Number((await context.params).id);
  if (!Number.isInteger(topicId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  if (!isReviewStatus(body?.status)) {
    return NextResponse.json({ error: "حالة غير صالحة" }, { status: 400 });
  }

  const [topic] = await db
    .select({ id: studyTopics.id, bookId: studyTopics.bookId })
    .from(studyTopics)
    .where(eq(studyTopics.id, topicId))
    .limit(1);
  if (!topic) return NextResponse.json({ error: "الموضوع غير موجود" }, { status: 404 });
  if (!(await canReviewBook(user, topic.bookId))) {
    return NextResponse.json({ error: "هذا الكتاب غير مسند إليك" }, { status: 403 });
  }

  const approved = body.status === "approved";
  await db.transaction(async (tx) => {
    await tx
      .update(studyTopics)
      .set({
        reviewStatus: body.status,
        reviewedBy: body.status === "pending" ? null : user.id,
        reviewedAt: body.status === "pending" ? null : new Date(),
        // Approved content must never be overwritten by a package sync.
        ...(approved ? { contentLocked: true } : {}),
      })
      .where(eq(studyTopics.id, topicId));
    if (approved) {
      await tx
        .update(quizQuestions)
        .set({ contentLocked: true })
        .where(eq(quizQuestions.topicId, topicId));
    }
  });

  return NextResponse.json({ ok: true });
}
