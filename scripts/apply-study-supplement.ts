/**
 * Adds to an existing data/study-packages/<slug>.json, from
 * data/study-supplements/<slug>.txt: lessons for pages no lesson covered, and
 * answers to the questions printed in the book. Running it again replaces what
 * it added before.
 *
 *   npx tsx scripts/apply-study-supplement.ts <slug>
 *
 *   @@<first>-<last PDF page> [v<volume>] | <title>    a new lesson, placed by page
 *     :sum  :exp  :kp (one per line)  :term ("term :: definition")
 *     :mcq  :tf ص|خ  :sa  :fb   as in build-study-draft.ts
 *   @<PDF page> [v<volume>]    the lesson holding this page gets the answers below
 *     :bq <label> | <short title>, then the answer (Markdown)
 *
 * Put new lessons before the answers, so an answer finds the lesson that holds its page.
 */
import fs from "fs";
import path from "path";
import { parseRiwaqStudyJson } from "../src/lib/study-schema";
import { list, pairs, question } from "./lib/draft-blocks";

type Topic = {
  key?: string;
  order?: number;
  title: string;
  page_start: number;
  page_end: number | null;
  questions: Array<Record<string, unknown>>;
  content?: { segments?: unknown[]; book_questions?: Array<{ q: string; a: string }> } | null;
  [k: string]: unknown;
};
type Chapter = { key?: string; volume_number?: number | null; topics: Topic[] };

const slug = process.argv[2];
if (!slug) throw new Error("usage: apply-study-supplement.ts <slug>");
const OUT = path.resolve("data/study-packages", `${slug}.json`);
const pkg = JSON.parse(fs.readFileSync(OUT, "utf8")) as { chapters: Chapter[] };
const source = fs.readFileSync(path.resolve("data/study-supplements", `${slug}.txt`), "utf8");

const ADDED = "-s"; // keys of lessons added here: <chapter key>-s<first page>
pkg.chapters.forEach((c, ci) => {
  c.key ??= `c${ci + 1}`;
  // The sync derives missing keys from the position, so pin them before inserting:
  // otherwise students' progress would move to the neighbouring lesson.
  if (!c.topics.some((t) => t.key?.startsWith(`${c.key}${ADDED}`))) {
    c.topics.forEach((t, ti) => (t.key ??= `${c.key}-t${ti + 1}`));
  }
  c.topics = c.topics.filter((t) => !t.key!.startsWith(`${c.key}${ADDED}`));
  for (const t of c.topics) {
    if (!t.content?.book_questions) continue;
    if (t.content.segments?.length) t.content.book_questions = [];
    else delete t.content;
  }
});

/** The last lesson of the volume that starts at or before the page. */
function lessonAt(page: number, volume: number) {
  let found: { chapter: Chapter; index: number } | null = null;
  for (const chapter of pkg.chapters) {
    if ((chapter.volume_number ?? 1) !== volume) continue;
    chapter.topics.forEach((t, index) => {
      if (t.page_start <= page && (!found || t.page_start >= found.chapter.topics[found.index].page_start)) found = { chapter, index };
    });
  }
  return found as { chapter: Chapter; index: number } | null;
}

let topic: Topic | null = null;
let isNew = false;
let lessons = 0;
let answered = 0;
const labels = new Set<string>();

function block(head: string, body: string, line: number) {
  const where = `${slug}.txt:${line}`;
  const text = body.trim();
  if (head.startsWith("@")) {
    const m = head.match(/^(@@?)(\d+)(?:-(\d+))?(?:\s+v(\d+))?(?:\s*\|\s*(.+))?$/);
    if (!m) throw new Error(`${where}: cannot read "${head}"`);
    const [, at, first, last, volume, title] = m;
    isNew = at === "@@";
    if (isNew) {
      if (!title || !last) throw new Error(`${where}: a lesson needs pages and a title`);
      const place = lessonAt(Number(first), Number(volume ?? 1));
      if (!place) throw new Error(`${where}: no lesson before page ${first}`);
      topic = {
        key: `${place.chapter.key}${ADDED}${first}`,
        title: title.trim(),
        page_start: Number(first),
        page_end: Number(last),
        original_text: null,
        summary: "",
        explanation: "",
        key_points: [],
        terms: [],
        questions: [],
      };
      place.chapter.topics.splice(place.index + 1, 0, topic);
      lessons++;
    } else {
      const place = lessonAt(Number(first), Number(volume ?? 1));
      if (!place) throw new Error(`${where}: no lesson at page ${first}`);
      topic = place.chapter.topics[place.index];
    }
    return;
  }
  if (!topic) throw new Error(`${where}: block outside a lesson`);
  const [kind, arg = ""] = head.slice(1).split(/\s+/);
  if (kind === "bq") {
    const [label, title] = head.slice(4).split("|").map((s) => s.trim());
    if (!label || !title || !text) throw new Error(`${where}: :bq needs "<label> | <title>" and an answer`);
    if (labels.has(label)) throw new Error(`${where}: "${label}" answered twice`);
    labels.add(label);
    const t = topic;
    t.content ??= { segments: [] };
    (t.content.book_questions ??= []).push({ q: `${label}: ${title}`, a: text });
    answered++;
    return;
  }
  if (!isNew) throw new Error(`${where}: only :bq is allowed under "@<page>"`);
  if (kind === "exp") topic.explanation = text;
  else if (kind === "sum") topic.summary = text;
  else if (kind === "kp") topic.key_points = list(text);
  else if (kind === "term") topic.terms = pairs(text, "term", "definition");
  else topic.questions.push(question(kind, arg, text, where));
}

let head = "";
let body: string[] = [];
let start = 0;
source.split("\n").concat("@").forEach((line, i) => {
  if (/^(@|:[a-z])/.test(line)) {
    if (head) block(head, body.join("\n"), start);
    [head, body, start] = [line.trim(), [], i + 1];
  } else body.push(line);
});

for (const c of pkg.chapters) c.topics.forEach((t, i) => (t.order = i + 1));
const parsed = parseRiwaqStudyJson(JSON.stringify(pkg));
if (!parsed.ok) throw new Error("Invalid package: " + parsed.error);
fs.writeFileSync(OUT, `${JSON.stringify(pkg, null, 2)}\n`);
console.log(`${slug}: ${lessons} lessons added, ${answered} book questions answered`);
