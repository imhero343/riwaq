import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { quizQuestions, reviewNotes, studyTopics } from "@/db/schema";
import { getCurrentReviewer, isStaff } from "@/lib/review";
import { emptyToNull, parsePayload, questionEditSchema, revalidateBook } from "@/lib/review-edit";

/** Staff edit of one question. Its topic goes back to "pending" for the teacher. */
export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentReviewer();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const questionId = Number((await context.params).id);
  if (!Number.isInteger(questionId)) return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  const parsed = questionEditSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const [q] = await db.select().from(quizQuestions).where(eq(quizQuestions.id, questionId)).limit(1);
  if (!q) return NextResponse.json({ error: "السؤال غير موجود" }, { status: 404 });
  const payload = parsePayload(q.type, parsed.data.payload);
  if (typeof payload === "string") return NextResponse.json({ error: payload }, { status: 400 });

  const d = parsed.data;
  await db.transaction(async (tx) => {
    await tx
      .update(quizQuestions)
      .set({
        question: d.question,
        difficulty: d.difficulty,
        explanation: emptyToNull(d.explanation),
        payload,
        contentLocked: true,
      })
      .where(eq(quizQuestions.id, questionId));
    if (q.topicId) {
      await tx
        .update(studyTopics)
        .set({ reviewStatus: "pending", reviewedBy: null, reviewedAt: null })
        .where(eq(studyTopics.id, q.topicId));
    }
    if (d.resolveNoteIds?.length) {
      await tx
        .update(reviewNotes)
        .set({ status: "resolved", resolvedBy: user.id, resolvedAt: new Date() })
        .where(and(eq(reviewNotes.bookId, q.bookId), inArray(reviewNotes.id, d.resolveNoteIds)));
    }
  });
  await revalidateBook(q.bookId);
  return NextResponse.json({ ok: true });
}
