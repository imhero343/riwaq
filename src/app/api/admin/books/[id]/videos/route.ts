import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  books,
  bookTeachers,
  lessonVideos,
  studyChapters,
  studyTopics,
} from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { detectVideoSource } from "@/lib/video";

const segmentSchema = z.object({
  title: z.string().trim().min(1, "يرجى إدخال عنوان للمقطع"),
  chapterId: z.number().int().positive().optional().nullable(),
  topicId: z.number().int().positive().optional().nullable(),
  startSeconds: z.number().int().min(0).default(0),
  endSeconds: z.number().int().min(1).optional().nullable(),
  durationSeconds: z.number().int().min(1).optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

const createVideosPayloadSchema = z.object({
  teacherId: z.number().int().positive("يرجى اختيار الأستاذ"),
  videoUrl: z.string().trim().min(5, "يرجى إدخال رابط فيديو صحيح"),
  segments: z.array(segmentSchema).min(1, "يرجى إضافة مقطع واحد على الأقل"),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف كتاب غير صالح" }, { status: 400 });
  }

  const videos = await db
    .select()
    .from(lessonVideos)
    .where(eq(lessonVideos.bookId, bookId))
    .orderBy(asc(lessonVideos.sortOrder), asc(lessonVideos.startSeconds), asc(lessonVideos.id));

  return NextResponse.json({ videos });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف كتاب غير صالح" }, { status: 400 });
  }

  const [existingBook] = await db
    .select({ id: books.id })
    .from(books)
    .where(eq(books.id, bookId))
    .limit(1);
  if (!existingBook) {
    return NextResponse.json({ error: "الكتاب غير موجود" }, { status: 404 });
  }

  try {
    const body = await request.json();
    // Accept either batch `{ teacherId, videoUrl, segments: [...] }` or single-object shorthand
    const normalizedBody = Array.isArray(body?.segments)
      ? body
      : {
          teacherId: body?.teacherId,
          videoUrl: body?.videoUrl,
          segments: [
            {
              title: body?.title,
              chapterId: body?.chapterId ?? null,
              topicId: body?.topicId ?? null,
              startSeconds: body?.startSeconds ?? 0,
              endSeconds: body?.endSeconds ?? null,
              durationSeconds: body?.durationSeconds ?? null,
              notes: body?.notes ?? null,
              sortOrder: body?.sortOrder,
            },
          ],
        };

    const parsed = createVideosPayloadSchema.safeParse(normalizedBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات الفيديو غير صالحة" },
        { status: 400 }
      );
    }

    const { teacherId, videoUrl, segments } = parsed.data;

    // Verify teacher belongs to this book
    const [teacher] = await db
      .select({ id: bookTeachers.id })
      .from(bookTeachers)
      .where(and(eq(bookTeachers.id, teacherId), eq(bookTeachers.bookId, bookId)))
      .limit(1);
    if (!teacher) {
      return NextResponse.json(
        { error: "الأستاذ المحدد غير مرتبط بهذا الكتاب" },
        { status: 400 }
      );
    }

    const detected = detectVideoSource(videoUrl);

    // Fetch book topics & chapters to validate ownership & auto-resolve chapterId from topicId
    const [bookTopics, bookChapters, existingVideos] = await Promise.all([
      db
        .select({ id: studyTopics.id, chapterId: studyTopics.chapterId })
        .from(studyTopics)
        .where(eq(studyTopics.bookId, bookId)),
      db
        .select({ id: studyChapters.id })
        .from(studyChapters)
        .where(eq(studyChapters.bookId, bookId)),
      db
        .select({ id: lessonVideos.id })
        .from(lessonVideos)
        .where(eq(lessonVideos.bookId, bookId)),
    ]);

    const topicToChapter = new Map(bookTopics.map((tp) => [tp.id, tp.chapterId]));
    const chapterSet = new Set(bookChapters.map((ch) => ch.id));

    const valuesToInsert = [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]!;
      const startSec = seg.startSeconds ?? 0;
      const endSec = seg.endSeconds ?? null;
      if (endSec !== null && endSec <= startSec) {
        return NextResponse.json(
          {
            error: `في المقطع "${seg.title}": وقت النهاية يجب أن يكون أكبر من وقت البداية`,
          },
          { status: 400 }
        );
      }

      let resolvedTopicId: number | null = seg.topicId ?? null;
      let resolvedChapterId: number | null = seg.chapterId ?? null;

      if (resolvedTopicId !== null) {
        const chId = topicToChapter.get(resolvedTopicId);
        if (!chId) {
          return NextResponse.json(
            { error: "أحد المواضيع المحددة لا ينتمي لهذا الكتاب" },
            { status: 400 }
          );
        }
        resolvedChapterId = chId;
      } else if (resolvedChapterId !== null && !chapterSet.has(resolvedChapterId)) {
        resolvedChapterId = null;
      }

      valuesToInsert.push({
        bookId,
        teacherId,
        chapterId: resolvedChapterId,
        topicId: resolvedTopicId,
        title: seg.title,
        sourceType: detected.sourceType,
        videoUrl: detected.normalizedUrl,
        youtubeId: detected.youtubeId,
        startSeconds: startSec,
        endSeconds: endSec,
        durationSeconds:
          seg.durationSeconds ??
          (endSec !== null ? Math.max(1, endSec - startSec) : null),
        notes: seg.notes || null,
        sortOrder: seg.sortOrder ?? existingVideos.length + i,
      });
    }

    const inserted = await db
      .insert(lessonVideos)
      .values(valuesToInsert)
      .returning();

    return NextResponse.json({ videos: inserted }, { status: 201 });
  } catch (err) {
    console.error("Create lesson video error:", err);
    return NextResponse.json({ error: "فشل حفظ الفيديو" }, { status: 500 });
  }
}
