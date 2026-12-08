import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { supplements } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

const supplementSchema = z.object({
  title: z.string().min(2, "عنوان الملحق مطلوب"),
  type: z.enum(["tree", "summary", "footnote", "exam", "other"]).default("tree"),
  description: z.string().optional().nullable(),
  filePath: z.string().optional().nullable(),
  fileSizeBytes: z.number().int().nonnegative().optional().nullable(),
  mimeType: z.string().optional().nullable(),
  telegramUrl: z.string().optional().nullable(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) {
    return NextResponse.json({ error: "معرف الكتاب غير صالح" }, { status: 400 });
  }

  const body = await request.json();
  const parsed = supplementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "بيانات الملحق غير صالحة" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [created] = await db
    .insert(supplements)
    .values({
      bookId,
      title: d.title.trim(),
      type: d.type,
      description: d.description?.trim() || null,
      filePath: d.filePath || null,
      fileSizeBytes: d.fileSizeBytes ?? null,
      mimeType: d.mimeType || null,
      telegramUrl: d.telegramUrl?.trim() || null,
    })
    .returning();

  return NextResponse.json({ supplement: created }, { status: 201 });
}
