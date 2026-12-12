import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { bookTeachers, lessonAudios } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { storage } from "@/lib/storage";

const updateTeacherSchema = z.object({
  name: z.string().trim().min(2, "اسم الأستاذ قصير جداً").optional(),
  title: z.string().trim().optional().nullable(),
  bio: z.string().trim().optional().nullable(),
  playlistUrl: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const teacherId = Number(id);
  if (!Number.isInteger(teacherId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateTeacherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = {};
    if (d.name !== undefined) updates.name = d.name;
    if (d.title !== undefined) updates.title = d.title || null;
    if (d.bio !== undefined) updates.bio = d.bio || null;
    if (d.playlistUrl !== undefined) updates.playlistUrl = d.playlistUrl || null;
    if (d.sortOrder !== undefined) updates.sortOrder = d.sortOrder;

    const [updated] = await db
      .update(bookTeachers)
      .set(updates)
      .where(eq(bookTeachers.id, teacherId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "الأستاذ غير موجود" }, { status: 404 });
    }
    return NextResponse.json({ teacher: updated });
  } catch (err) {
    console.error("Update teacher error:", err);
    return NextResponse.json({ error: "فشل تحديث بيانات الأستاذ" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const teacherId = Number(id);
  if (!Number.isInteger(teacherId)) {
    return NextResponse.json({ error: "معرف غير صالح" }, { status: 400 });
  }

  const teacherAudioRows = await db
    .select({ filePath: lessonAudios.filePath })
    .from(lessonAudios)
    .where(eq(lessonAudios.teacherId, teacherId));

  const [deleted] = await db
    .delete(bookTeachers)
    .where(eq(bookTeachers.id, teacherId))
    .returning();

  if (!deleted) {
    return NextResponse.json({ error: "الأستاذ غير موجود" }, { status: 404 });
  }

  // Safely remove any uploaded audio files that are no longer referenced anywhere
  const uniquePaths = [...new Set(teacherAudioRows.map((r) => r.filePath))];
  for (const fp of uniquePaths) {
    const remaining = await db
      .select({ id: lessonAudios.id })
      .from(lessonAudios)
      .where(eq(lessonAudios.filePath, fp))
      .limit(1);
    if (remaining.length === 0) {
      await storage.delete(fp);
    }
  }

  return NextResponse.json({ ok: true, id: teacherId });
}
