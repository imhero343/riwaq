import { NextRequest, NextResponse } from "next/server";
import { asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { curriculumNodes, nodeBooks } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { slugifyArabic } from "@/lib/arabic";

const nodeTranslationLocaleSchema = z
  .object({
    name: z.string().optional(),
    nodeType: z.string().optional(),
    description: z.string().optional(),
  })
  .optional();

const createNodeSchema = z.object({
  parentId: z.number().int().positive().nullable().optional(),
  name: z.string().min(1, "اسم العقدة مطلوب"),
  nodeType: z.string().min(1).default("مرحلة"),
  description: z.string().optional().nullable(),
  translations: z
    .object({
      fa: nodeTranslationLocaleSchema,
      en: nodeTranslationLocaleSchema,
    })
    .optional(),
});

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  const [nodes, links] = await Promise.all([
    db
      .select()
      .from(curriculumNodes)
      .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
    db.query.nodeBooks.findMany({
      orderBy: [asc(nodeBooks.sortOrder), asc(nodeBooks.id)],
      with: {
        book: {
          columns: { id: true, slug: true, title: true, author: true },
        },
      },
    }),
  ]);

  return NextResponse.json({ nodes, links });
}

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  try {
    const body = await request.json();
    const parsed = createNodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const parentId = d.parentId ?? null;

    // Count existing siblings to assign next sortOrder
    const siblings = await db
      .select({ id: curriculumNodes.id })
      .from(curriculumNodes)
      .where(
        parentId === null
          ? isNull(curriculumNodes.parentId)
          : eq(curriculumNodes.parentId, parentId)
      );

    let slug = slugifyArabic(d.name);
    const dup = await db
      .select({ id: curriculumNodes.id })
      .from(curriculumNodes)
      .where(eq(curriculumNodes.slug, slug))
      .limit(1);
    if (dup.length > 0) {
      slug = `${slug}-${Date.now().toString().slice(-4)}`;
    }

    const [created] = await db
      .insert(curriculumNodes)
      .values({
        parentId,
        slug,
        name: d.name.trim(),
        nodeType: d.nodeType.trim() || "مرحلة",
        description: d.description?.trim() || null,
        translations: d.translations ?? {},
        sortOrder: siblings.length + 1,
      })
      .returning();

    return NextResponse.json({ node: created }, { status: 201 });
  } catch (err) {
    console.error("Create tree node error:", err);
    return NextResponse.json({ error: "تعذر إنشاء العقدة" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  if (request.nextUrl.searchParams.get("reset") !== "1") {
    return NextResponse.json({ error: "تأكيد مطلوب" }, { status: 400 });
  }

  // Deletes all tree nodes cleanly while keeping books & uploaded files completely intact
  await db.delete(curriculumNodes);
  return NextResponse.json({ ok: true });
}
