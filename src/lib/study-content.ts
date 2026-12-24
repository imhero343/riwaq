import { z } from "zod";

/**
 * Rich, paragraph-by-paragraph study content for a topic ("شرح مزجي"):
 * the book text split into segments, each followed by its explanation,
 * examples, parsing (إعراب) and notes. Stored as JSON on study_topics.
 */
const example = z.object({ text: z.string().min(1), note: z.string().default("") });
const i3rab = z.object({ word: z.string().min(1), analysis: z.string().min(1) });

export const studyContentSchema = z.object({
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
