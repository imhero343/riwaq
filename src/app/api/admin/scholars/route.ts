import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { scholars } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { normalizeArabic } from "@/lib/arabic";
import { slugifyScholarName } from "@/lib/scholars";

const createScholarSchema = z.object({
  name: z.string().trim().min(2, "يرجى إدخال اسم المؤلف أو الأستاذ"),
  slug: z.string().trim().optional().nullable(),
  role: z.enum(["author", "teacher", "both"]).default("author"),
  title: z.string().trim().optional().nullable(),
  era: z.string().trim().optional().nullable(),
  hawza: z.string().trim().optional().nullable(),
  bio: z.string().trim().optional().nullable(),
  avatarPath: z.string().trim().optional().nullable(),
  youtubeUrl: z.string().trim().optional().nullable(),
  websiteUrl: z.string().trim().optional().nullable(),
  isFeatured: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const list = await db
    .select()
    .from(scholars)
    .orderBy(asc(scholars.sortOrder), asc(scholars.id));

  return NextResponse.json({ scholars: list });
}

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  try {
    const body = await request.json();
    const parsed = createScholarSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const baseSlug = d.slug?.trim()
      ? slugifyScholarName(d.slug)
      : slugifyScholarName(d.name);

    // Ensure slug uniqueness cleanly
    let finalSlug = baseSlug;
    let suffix = 2;
    while (true) {
      const [hit] = await db
        .select({ id: scholars.id })
        .from(scholars)
        .where(eq(scholars.slug, finalSlug))
        .limit(1);
      if (!hit) break;
      finalSlug = `${baseSlug}-${suffix++}`;
    }

    const existingCount = (await db.select({ id: scholars.id }).from(scholars)).length;

    const [created] = await db
      .insert(scholars)
      .values({
        slug: finalSlug,
        name: d.name,
        role: d.role,
        title: d.title || null,
        era: d.era || null,
        hawza: d.hawza || null,
        bio: d.bio || null,
        avatarPath: d.avatarPath || null,
        youtubeUrl: d.youtubeUrl || null,
        websiteUrl: d.websiteUrl || null,
        normalizedName: normalizeArabic(d.name),
        isFeatured: d.isFeatured ?? false,
        sortOrder: d.sortOrder ?? existingCount + 1,
      })
      .returning();

    return NextResponse.json({ scholar: created }, { status: 201 });
  } catch (err) {
    console.error("Create scholar error:", err);
    return NextResponse.json({ error: "فشل إضافة العالِم أو الأستاذ" }, { status: 500 });
  }
}
