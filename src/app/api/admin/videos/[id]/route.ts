import { NextRequest, NextResponse } from "next/server";
import { and, eq, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookTeachers, lessonVideos, studyTopics } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { detectVideoSource } from "@/lib/video";
import { storage } from "@/lib/storage";
import { isHostedFileUrl } from "@/lib/hosted-files";

const updateVideoSchema = z.object({
  teacherId: z.number().int().positive().optional(),
  chapterId: z.number().int().positive().optional().nullable(),
  topicId: z.number().int().positive().optional().nullable(),
  title: z.string().trim().min(1).optional(),
  videoUrl: z.string().trim().min(5).optional(),
  downloadFilePath: z.string().trim().optional().nullable(),
  downloadFileSizeBytes: z.number().int().nonnegative().optional().nullable(),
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
  const videoId = Number(id);
  if (!Number.isInteger(videoId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(lessonVideos)
    .where(eq(lessonVideos.id, videoId))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "الفيديو غير موجود" }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateVideoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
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

    const updates: Record<string, unknown> = {};
    if (d.title !== undefined) updates.title = d.title;
    if (d.notes !== undefined) updates.notes = d.notes || null;
    if (d.sortOrder !== undefined) updates.sortOrder = d.sortOrder;
    if (d.startSeconds !== undefined) updates.startSeconds = d.startSeconds;
    if (d.endSeconds !== undefined) updates.endSeconds = d.endSeconds;
    if (d.durationSeconds !== undefined) updates.durationSeconds = d.durationSeconds;
    if (d.downloadFilePath !== undefined) {
      updates.downloadFilePath = d.downloadFilePath || null;
    }
    if (d.downloadFileSizeBytes !== undefined) {
      updates.downloadFileSizeBytes = d.downloadFileSizeBytes;
    }

    if (d.teacherId !== undefined) {
      const [tRow] = await db
        .select({ id: bookTeachers.id })
        .from(bookTeachers)
        .where(
          and(eq(bookTeachers.id, d.teacherId), eq(bookTeachers.bookId, existing.bookId))
        )
        .limit(1);
      if (!tRow) {
        return NextResponse.json(
          { error: "الأستاذ غير مرتبط بهذا الكتاب" },
          { status: 400 }
        );
      }
      updates.teacherId = d.teacherId;
    }

    if (d.videoUrl !== undefined) {
      const detected = detectVideoSource(d.videoUrl);
      updates.sourceType = detected.sourceType;
      updates.videoUrl = detected.normalizedUrl;
      updates.youtubeId = detected.youtubeId;
    }

    if (d.topicId !== undefined) {
      if (d.topicId === null) {
        updates.topicId = null;
        if (d.chapterId !== undefined) updates.chapterId = d.chapterId;
      } else {
        const [tp] = await db
          .select({ id: studyTopics.id, chapterId: studyTopics.chapterId })
          .from(studyTopics)
          .where(
            and(eq(studyTopics.id, d.topicId), eq(studyTopics.bookId, existing.bookId))
          )
          .limit(1);
        if (!tp) {
          return NextResponse.json(
            { error: "الموضوع غير مرتبط بهذا الكتاب" },
            { status: 400 }
          );
        }
        updates.topicId = tp.id;
        updates.chapterId = tp.chapterId;
      }
    } else if (d.chapterId !== undefined) {
      updates.chapterId = d.chapterId;
    }

    const [updated] = await db
      .update(lessonVideos)
      .set(updates)
      .where(eq(lessonVideos.id, videoId))
      .returning();

    return NextResponse.json({ video: updated });
  } catch (err) {
    console.error("Update video error:", err);
    return NextResponse.json({ error: "فشل تحديث بيانات الفيديو" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const videoId = Number(id);
  if (!Number.isInteger(videoId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const [deleted] = await db
    .delete(lessonVideos)
    .where(eq(lessonVideos.id, videoId))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "الفيديو غير موجود" }, { status: 404 });
  }

  // Safely clean up any uploaded site/Blob video file if no sibling segments still use it
  const candidatePaths = [
    ...new Set(
      [deleted.downloadFilePath, deleted.sourceType === "direct" ? deleted.videoUrl : null]
        .filter((p): p is string => Boolean(p))
        .filter(
          (p) =>
            p.startsWith("videos/") ||
            isHostedFileUrl(p)
        )
    ),
  ];

  for (const fp of candidatePaths) {
    const remaining = await db
      .select({ id: lessonVideos.id })
      .from(lessonVideos)
      .where(
        and(
          ne(lessonVideos.id, videoId),
          or(
            eq(lessonVideos.downloadFilePath, fp),
            eq(lessonVideos.videoUrl, fp)
          )
        )
      )
      .limit(1);
    if (remaining.length === 0) {
      await storage.delete(fp);
    }
  }

  return NextResponse.json({ ok: true, id: videoId });
}
