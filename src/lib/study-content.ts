import { z } from "zod";

/**
 * Rich, paragraph-by-paragraph study content for a topic ("شرح مزجي"):
 * the book text split into segments, each followed by its explanation,
 * examples, parsing (إعراب) and notes. Stored as JSON on study_topics.
 */
// In `text`, {braces} mark the letters the rule applies to; they are shown in colour.
const example = z.object({ text: z.string().min(1), note: z.string().default("") });
const i3rab = z.object({ word: z.string().min(1), analysis: z.string().min(1) });

/** A teacher's recording of this lesson, played by the host site's own embeddable player. */
const audioEmbed = z.object({
  title: z.string().min(1),
  speaker: z.string().min(1),
  duration: z.string().default(""),
  embed_url: z.string().regex(/^https:\/\/shiavoice\.com\/embed-[A-Za-z0-9]+$/, "رابط المشغّل غير مدعوم"),
});

export const studyContentSchema = z.object({
  audio: z.array(audioEmbed).optional().default([]),
  matn: z.string().nullable().optional(),
  matn_explanation: z.string().nullable().optional(),
  segments: z
    .array(
      z.object({
        text: z.string().min(1),
        // "idea": `text` is our own statement of the point, not a quotation from the book.
        kind: z.enum(["quote", "idea"]).optional(),
        explanation: z.string().min(1),
        examples: z.array(example).optional().default([]),
        i3rab: z.array(i3rab).optional().default([]),
        note: z.string().nullable().optional(),
      })
    )
    // Empty when the lesson keeps its flat commentary and only adds the book's questions.
    .optional()
    .default([]),
  summary: z.string().nullable().optional(),
  pitfalls: z.array(z.string().min(1)).optional().default([]),
  terms: z
    .array(z.object({ term: z.string().min(1), definition: z.string().min(1), example: z.string().optional().default("") }))
    .optional()
    .default([]),
  exercise: z
    .object({
      source: z.string().default(""),
      prompt: z.string().default(""),
      items: z.array(z.object({ sentence: z.string().min(1), answer: z.string().min(1) })).min(1),
    })
    .nullable()
    .optional(),
  book_questions: z.array(z.object({ q: z.string().min(1), a: z.string().min(1) })).optional().default([]),
  source_note: z.string().nullable().optional(),
});

export type StudyContent = z.infer<typeof studyContentSchema>;
