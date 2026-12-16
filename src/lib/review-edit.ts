import { revalidatePath } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { books, type QuizQuestionPayload } from "@/db/schema";
import { studyContentSchema } from "@/lib/study-content";

const text = (max: number) => z.string().trim().max(max);

export const topicContentSchema = z.object({
  title: text(500).min(1, "العنوان مطلوب"),
  originalText: text(20000).nullable(),
  summary: text(5000).nullable(),
  explanation: text(60000).min(1, "الشرح مطلوب"),
  keyPoints: z.array(text(2000).min(1)).max(50),
  terms: z.array(z.object({ term: text(300).min(1), definition: text(3000).min(1) })).max(80),
  resolveNoteIds: z.array(z.number().int()).max(200).optional(),
  content: studyContentSchema.nullable().optional(),
});

const nonEmpty = z.array(text(1000).min(1));

export const questionEditSchema = z.object({
  question: text(4000).min(1, "نص السؤال مطلوب"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  explanation: text(6000).nullable(),
  payload: z.unknown(),
  resolveNoteIds: z.array(z.number().int()).max(200).optional(),
});

/** Validate a payload against the question's (unchanged) type. */
export function parsePayload(type: string, payload: unknown): QuizQuestionPayload | string {
  if (type === "mcq") {
    const r = z
      .object({ options: nonEmpty.min(2).max(8), correctIndex: z.number().int().min(0) })
      .safeParse(payload);
    if (!r.success) return "الخيارات غير صالحة (خياران على الأقل ولا خيار فارغ)";
    if (r.data.correctIndex >= r.data.options.length) return "اختر الجواب الصحيح";
    return r.data;
  }
  if (type === "true_false") {
    const r = z.object({ correctAnswer: z.boolean() }).safeParse(payload);
    return r.success ? r.data : "اختر صح أو خطأ";
  }
  if (type === "fill_blank") {
    const r = z.object({ blanks: z.array(nonEmpty.min(1)).min(1) }).safeParse(payload);
    return r.success ? r.data : "كل فراغ يحتاج جواباً واحداً على الأقل";
  }
  const r = z.object({ acceptedAnswers: nonEmpty.min(1) }).safeParse(payload);
  return r.success ? r.data : "أضف جواباً مقبولاً واحداً على الأقل";
}

export function emptyToNull(v: string | null) {
  return v && v.length ? v : null;
}

/** Public study pages read from the DB; drop any cached render of the book. */
export async function revalidateBook(bookId: number) {
  const [b] = await db.select({ slug: books.slug }).from(books).where(eq(books.id, bookId)).limit(1);
  if (b) revalidatePath(`/books/${b.slug}`);
}
