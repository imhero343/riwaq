import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { bookVolumes } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

const volumeSchema = z.object({
  volumeNumber: z.number().int().min(1).default(1),
  title: z.string().min(1, "عنوان الجزء مطلوب"),
  pdfPath: z.string().optional().nullable(),
  pdfSizeBytes: z.number().int().nonnegative().optional().nullable(),
  pageCount: z.number().int().positive().optional().nullable(),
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
  const parsed = volumeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "بيانات الجزء غير صالحة" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const [created] = await db
    .insert(bookVolumes)
    .values({
      bookId,
      volumeNumber: d.volumeNumber,
      title: d.title.trim(),
      pdfPath: d.pdfPath || null,
      pdfSizeBytes: d.pdfSizeBytes ?? null,
      pageCount: d.pageCount ?? null,
      telegramUrl: d.telegramUrl?.trim() || null,
      sortOrder: d.volumeNumber,
    })
    .returning();

  return NextResponse.json({ volume: created }, { status: 201 });
}
