/**
 * Builds data/study-packages/al-tuhfa-al-saniyya.json from the reviewed drafts in
 * data/study-drafts/al-tuhfa-al-saniyya (toc.json + units/*.json).
 * Run after editing a draft: `npm run tuhfa:build`, then commit the package;
 * the deploy's sync-study-packages step imports it in place.
 */
import fs from "fs/promises";
import path from "path";
import { parseRiwaqStudyJson } from "../src/lib/study-schema";

const DRAFTS = path.resolve(process.cwd(), "data/study-drafts/al-tuhfa-al-saniyya");
const OUT = path.resolve(process.cwd(), "data/study-packages/al-tuhfa-al-saniyya.json");

type Draft = {
  key: string;
  title: string;
  pages: [number, number];
  proofread?: string | null;
  matn: string | null;
  matnExplanation: string;
  segments: Array<{ text: string; explanation: string; examples?: Array<{ text: string; note?: string }>; i3rab?: Array<{ word: string; analysis: string }>; note?: string | null }>;
  summary?: string | null;
  pitfalls?: string[];
  terms?: Array<{ term: string; definition: string; example?: string }>;
  exercise?: { source?: string; prompt?: string; items: Array<{ sentence: string; answer: string }> } | null;
  bookQuestions?: Array<{ q: string; a: string }>;
  quiz: Array<
    | { type: "mcq"; question: string; options: string[]; correctIndex: number; explanation?: string }
    | { type: "true_false"; question: string; correctAnswer: boolean; explanation?: string }
    | { type: "short_answer"; question: string; acceptedAnswers: string[]; explanation?: string }
  >;
};

function toQuestion(q: Draft["quiz"][number]) {
  if (q.type === "mcq") return { type: "mcq", question: q.question, options: q.options, correct_index: q.correctIndex, explanation: q.explanation ?? null };
  if (q.type === "true_false") return { type: "true_false", question: q.question, correct_answer: q.correctAnswer, explanation: q.explanation ?? null };
  return { type: "short_answer", question: q.question, accepted_answers: q.acceptedAnswers, explanation: q.explanation ?? null };
}

async function main() {
  const toc = JSON.parse(await fs.readFile(path.join(DRAFTS, "toc.json"), "utf8"));
  const old = JSON.parse(await fs.readFile(OUT, "utf8").catch(() => "{}"));

  const chapters = [];
  for (const [ci, ch] of toc.chapters.entries()) {
    const topics = [];
    for (const [ti, ref] of ch.units.entries()) {
      const u: Draft = JSON.parse(await fs.readFile(path.join(DRAFTS, "units", `${ref.key}.json`), "utf8"));
      topics.push({
        key: u.key,
        order: ti + 1,
        title: u.title,
        page_start: u.pages[0],
        page_end: u.pages[1],
        original_text: u.matn,
        summary: null,
        explanation: u.matnExplanation,
        key_points: [],
        terms: (u.terms ?? []).map((t) => ({ term: t.term, definition: t.definition })),
        questions: u.quiz.map(toQuestion),
        content: {
          matn: u.matn,
          matn_explanation: u.matnExplanation,
          segments: u.segments.map((s) => ({
            text: s.text,
            explanation: s.explanation,
            examples: (s.examples ?? []).map((e) => ({ text: e.text, note: e.note ?? "" })),
            i3rab: s.i3rab ?? [],
            note: s.note ?? null,
          })),
          summary: u.summary ?? null,
          pitfalls: u.pitfalls ?? [],
          terms: (u.terms ?? []).map((t) => ({ term: t.term, definition: t.definition, example: t.example ?? "" })),
          exercise: u.exercise ? { source: u.exercise.source ?? "", prompt: u.exercise.prompt ?? "", items: u.exercise.items } : null,
          book_questions: u.bookQuestions ?? [],
          source_note: u.proofread ?? null,
        },
      });
    }
    chapters.push({ key: ch.key, order: ci + 1, title: ch.title, page_start: topics[0].page_start, topics });
  }

  const pkg = {
    schema_version: "riwaq-study-v2",
    language: "ar",
    volume_number: 1,
    overview:
      "«التحفة السنية بشرح المقدمة الآجرومية» لمحمد محيي الدين عبد الحميد، مشروحةً فقرةً فقرة: متن الآجرومية، ونص التحفة كاملاً، وتحت كل فقرة شرحها وأمثلتها وإعرابها، مع تمارين الكتاب وحلولها وأسئلة للاختبار. مقسّمة على 86 وحدة وفق متن الآجرومية، ومطابَقة مع صفحات النسخة المصوّرة.",
    chapters,
    book_exam_questions: old.book_exam_questions ?? [],
  };

  const json = JSON.stringify(pkg, null, 1);
  const parsed = parseRiwaqStudyJson(json);
  if (!parsed.ok) throw new Error("Invalid package: " + parsed.error);
  await fs.writeFile(OUT, json + "\n", "utf8");
  console.log("Wrote", path.relative(process.cwd(), OUT), parsed.summary);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
