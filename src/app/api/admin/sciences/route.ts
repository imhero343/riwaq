import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { sciences } from "@/db/schema";
import { getCurrentAdmin } from "@/lib/auth";
import { slugifyArabic } from "@/lib/arabic";

const scienceTranslationLocaleSchema = z
  .object({
    name: z.string().optional(),
    description: z.string().optional(),
  })
  .optional();

const scienceSchema = z.object({
  name: z.string().min(2, "اسم العلم مطلوب"),
  description: z.string().optional().nullable(),
  translations: z
    .object({
      fa: scienceTranslationLocaleSchema,
      en: scienceTranslationLocaleSchema,
    })
    .optional(),
  sortOrder: z.number().int().optional(),
});

export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  }
  const list = await db.select().from(sciences).orderBy(asc(sciences.sortOrder));
  return NextResponse.json({ sciences: list });
}

export async function POST(request: NextRequest) {
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const body = await request.json();
  const parsed = scienceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, { status: 400 });
  }

  let slug = slugifyArabic(parsed.data.name);
  const dup = await db.select({ id: sciences.id }).from(sciences).where(eq(sciences.slug, slug)).limit(1);
  if (dup.length > 0) slug = `${slug}-${Date.now().toString().slice(-4)}`;

  const [created] = await db
    .insert(sciences)
    .values({
      slug,
      name: parsed.data.name.trim(),
      description: parsed.data.description?.trim() || null,
      translations: parsed.data.translations ?? {},
      sortOrder: parsed.data.sortOrder ?? 0,
    })
    .returning();

  return NextResponse.json({ science: created }, { status: 201 });
}
