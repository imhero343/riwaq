import { NextRequest, NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { reviewNotes, studyTopics } from "@/db/schema";
import { getCurrentReviewer, isStaff } from "@/lib/review";
import { emptyToNull, revalidateBook, topicContentSchema } from "@/lib/review-edit";

/**
 * Staff edit of a topic's text. The topic is locked against package syncs and
 * goes back to "pending" so the teacher checks the corrected version.
 */
export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentReviewer();
  if (!user || !isStaff(user)) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const topicId = Number((await context.params).id);
  if (!Number.isInteger(topicId)) return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  const parsed = topicContentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }
  const [topic] = await db
    .select({ id: studyTopics.id, bookId: studyTopics.bookId })
    .from(studyTopics)
    .where(eq(studyTopics.id, topicId))
    .limit(1);
  if (!topic) return NextResponse.json({ error: "الموضوع غير موجود" }, { status: 404 });

  const d = parsed.data;
  await db.transaction(async (tx) => {
    await tx
      .update(studyTopics)
      .set({
        title: d.title,
        originalText: emptyToNull(d.originalText),
        summary: emptyToNull(d.summary),
        explanation: d.explanation,
        keyPoints: d.keyPoints,
        terms: d.terms,
        ...(d.content !== undefined ? { studyContent: d.content } : {}),
        contentLocked: true,
        reviewStatus: "pending",
        reviewedBy: null,
        reviewedAt: null,
      })
      .where(eq(studyTopics.id, topicId));
    if (d.resolveNoteIds?.length) {
      await tx
        .update(reviewNotes)
        .set({ status: "resolved", resolvedBy: user.id, resolvedAt: new Date() })
        .where(and(eq(reviewNotes.topicId, topicId), inArray(reviewNotes.id, d.resolveNoteIds)));
    }
  });
  await revalidateBook(topic.bookId);
  return NextResponse.json({ ok: true });
}
