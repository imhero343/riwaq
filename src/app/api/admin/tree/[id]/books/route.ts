import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { nodeBooks } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";

const linkBookSchema = z.object({
  bookId: z.number().int().positive("اختر كتاباً"),
  term: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const { id } = await context.params;
  const nodeId = Number(id);
  if (!Number.isInteger(nodeId)) {
    return NextResponse.json({ error: "معرف العقدة غير صالح" }, { status: 400 });
  }

  const body = await request.json();
  const parsed = linkBookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
      { status: 400 }
    );
  }

  try {
    const existing = await db
      .select({ id: nodeBooks.id })
      .from(nodeBooks)
      .where(eq(nodeBooks.nodeId, nodeId));

    const [created] = await db
      .insert(nodeBooks)
      .values({
        nodeId,
        bookId: parsed.data.bookId,
        term: parsed.data.term?.trim() || null,
        notes: parsed.data.notes?.trim() || null,
        sortOrder: existing.length + 1,
      })
      .returning();

    return NextResponse.json({ link: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "هذا الكتاب مرتبط مسبقاً بهذه العقدة" },
      { status: 409 }
    );
  }
}
