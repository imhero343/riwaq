import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { reviewNotes } from "@/db/schema";
import { canReviewBook, getCurrentReviewer, isStaff } from "@/lib/review";

/** Mark a note resolved / reopen it, or delete it (author or staff only). */
async function loadNote(id: number) {
  const [note] = await db.select().from(reviewNotes).where(eq(reviewNotes.id, id)).limit(1);
  return note ?? null;
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentReviewer();
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const note = await loadNote(Number((await context.params).id));
  if (!note) return NextResponse.json({ error: "الملاحظة غير موجودة" }, { status: 404 });
  if (!(await canReviewBook(user, note.bookId))) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (body?.status !== "open" && body?.status !== "resolved") {
    return NextResponse.json({ error: "حالة غير صالحة" }, { status: 400 });
  }
  await db
    .update(reviewNotes)
    .set(
      body.status === "resolved"
        ? { status: "resolved", resolvedBy: user.id, resolvedAt: new Date() }
        : { status: "open", resolvedBy: null, resolvedAt: null }
    )
    .where(eq(reviewNotes.id, note.id));
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getCurrentReviewer();
  if (!user) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const note = await loadNote(Number((await context.params).id));
  if (!note) return NextResponse.json({ error: "الملاحظة غير موجودة" }, { status: 404 });
  if (!isStaff(user) && note.authorId !== user.id) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  }
  await db.delete(reviewNotes).where(eq(reviewNotes.id, note.id));
  return NextResponse.json({ ok: true });
}
