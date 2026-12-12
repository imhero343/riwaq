import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lessonAudios, studyTopics } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { storage } from "@/lib/storage";

const updateAudioSchema = z.object({
  title: z.string().trim().min(1).optional(),
  chapterId: z.number().int().positive().optional().nullable(),
  topicId: z.number().int().positive().optional().nullable(),
  startSeconds: z.number().int().min(0).optional(),
  endSeconds: z.number().int().min(1).optional().nullable(),
  durationSeconds: z.number().int().min(1).optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const audioId = Number(id);
  if (!Number.isInteger(audioId)) {
    return NextResponse.json({ error: "معرف صوت غير صالح" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(lessonAudios)
    .where(eq(lessonAudios.id, audioId))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "المقطع الصوتي غير موجود" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateAudioSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات التحديث غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nextStart = d.startSeconds ?? existing.startSeconds;
    const nextEnd = d.endSeconds !== undefined ? d.endSeconds : existing.endSeconds;
    if (nextEnd !== null && nextEnd <= nextStart) {
      return NextResponse.json(
        { error: "وقت النهاية يجب أن يكون أكبر من وقت البداية" },
        { status: 400 }
      );
    }

    const patch: Record<string, unknown> = {};
    if (d.title !== undefined) patch.title = d.title;
    if (d.notes !== undefined) patch.notes = d.notes || null;
    if (d.sortOrder !== undefined) patch.sortOrder = d.sortOrder;
    if (d.startSeconds !== undefined) patch.startSeconds = d.startSeconds;
    if (d.endSeconds !== undefined) patch.endSeconds = d.endSeconds;
    if (d.durationSeconds !== undefined) patch.durationSeconds = d.durationSeconds;

    if (d.topicId !== undefined) {
      patch.topicId = d.topicId;
      if (d.topicId !== null) {
        const [tp] = await db
          .select({ chapterId: studyTopics.chapterId })
          .from(studyTopics)
          .where(eq(studyTopics.id, d.topicId))
          .limit(1);
        if (tp) patch.chapterId = tp.chapterId;
      } else if (d.chapterId !== undefined) {
        patch.chapterId = d.chapterId;
      }
    } else if (d.chapterId !== undefined) {
      patch.chapterId = d.chapterId;
    }

    const [updated] = await db
      .update(lessonAudios)
      .set(patch)
      .where(eq(lessonAudios.id, audioId))
      .returning();

    return NextResponse.json({ audio: updated });
  } catch (err) {
    console.error("Update audio error:", err);
    return NextResponse.json({ error: "فشل تحديث المقطع الصوتي" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const audioId = Number(id);
  if (!Number.isInteger(audioId)) {
    return NextResponse.json({ error: "معرف صوت غير صالح" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(lessonAudios)
    .where(eq(lessonAudios.id, audioId))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "المقطع الصوتي غير موجود" }, { status: 404 });
  }

  // Check if any OTHER split segments still reference the same uploaded audio file
  const otherRefs = await db
    .select({ id: lessonAudios.id })
    .from(lessonAudios)
    .where(
      and(
        eq(lessonAudios.filePath, existing.filePath),
        ne(lessonAudios.id, existing.id)
      )
    )
    .limit(1);

  await db.delete(lessonAudios).where(eq(lessonAudios.id, audioId));

  // Delete physical file / Vercel Blob ONLY when no sibling segments still use it
  if (otherRefs.length === 0) {
    await storage.delete(existing.filePath);
  }

  return NextResponse.json({ ok: true });
}
