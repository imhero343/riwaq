/**
 * Builds data/study-packages/<slug>.json from the plain-text drafts in
 * data/study-drafts/<slug>/*.txt (read in file-name order).
 *
 *   npx tsx scripts/build-study-draft.ts <slug> [ocr.json]
 *
 * With an OCR file ({pages:[{page,text}]}) every quoted passage is compared
 * with the pages its topic claims, and poor matches are listed.
 *
 * Draft format. A line starting with "#", "@" or ":" opens a block that runs
 * to the next such line ("###" and "|" inside a block are ordinary Markdown).
 *   #overview | #chapter <key> | <title> | #exam | #book
 *   @<key> | <title> | <first>-<last PDF page>
 *   :mean     overall meaning          :sum   summary
 *   :text     a passage of the book    :exp   its explanation
 *   :idea     the point in our own words, shown as an idea and not as a quotation
 *   :ex       examples, "text :: note" per line    :note  a caution
 *   :pit      common mistakes, one per line
 *   :term     "term :: definition" per line
 *   :mcq      question, then "+ right", "- wrong" lines
 *   :tf ص|خ   statement
 *   :sa       question, then "= answer ; variant"
 *   :fb       sentence with ___, then "= a ; variant | b"
 *   #answers <topic key> returns to a topic to answer the book's own questions:
 *   :bq <number> | <short title>, then the answer (Markdown)
 *   A question's last line, ". …", explains the answer.
 */
import fs from "fs";
import path from "path";
import { parseRiwaqStudyJson } from "../src/lib/study-schema";

type Obj = Record<string, unknown>;
type Segment = { text: string; kind?: "idea"; explanation: string; examples: Obj[]; note: string | null };
type Topic = Obj & { key: string; page_start: number; page_end: number; questions: Obj[]; content: Obj & { segments: Segment[]; book_questions: Array<{ q: string; a: string }> } };

const [slug, ocrFile] = process.argv.slice(2);
if (!slug) throw new Error("usage: build-study-draft.ts <slug> [ocr.json]");
const DIR = path.resolve("data/study-drafts", slug);
const OUT = path.resolve("data/study-packages", `${slug}.json`);

const chapters: Array<Obj & { key: string; topics: Topic[]; exam_questions: Obj[] }> = [];
const bookExam: Obj[] = [];
let overview = "";
let topic: Topic | null = null;
let target: Obj[] | null = null;

const list = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const pairs = (s: string, a: string, b: string) =>
  list(s).map((l) => {
    const [x, ...y] = l.split(" :: ");
    return { [a]: x.trim(), [b]: y.join(" :: ").trim() };
  });
const answers = (s: string) => s.split(";").map((x) => x.trim()).filter(Boolean);

const bookNumbers: number[] = [];
let mcqCount = 0;
function question(kind: string, arg: string, body: string, where: string): Obj {
  const lines = list(body);
  const last = lines[lines.length - 1];
  if (!last?.startsWith(". ")) throw new Error(`${where}: question has no ". explanation" line`);
  const explanation = lines.pop()!.slice(2);
  const ans = lines.filter((l) => /^[+\-=] /.test(l));
  const q = lines.filter((l) => !/^[+\-=] /.test(l)).join(" ");
  if (!q) throw new Error(`${where}: empty question`);
  if (kind === "tf") {
    if (arg !== "ص" && arg !== "خ") throw new Error(`${where}: :tf needs ص or خ`);
    return { type: "true_false", question: q, correct_answer: arg === "ص", explanation };
  }
  if (kind === "mcq") {
    const right = ans.filter((l) => l[0] === "+").map((l) => l.slice(2));
    const options = ans.filter((l) => l[0] === "-").map((l) => l.slice(2));
    if (right.length !== 1 || options.length < 2) throw new Error(`${where}: :mcq needs one "+" and two or more "-"`);
    // Spread the right answer over the positions, the same way on every build.
    const at = (mcqCount++ * 7 + 2) % (options.length + 1);
    options.splice(at, 0, right[0]);
    return { type: "mcq", question: q, options, correct_index: at, explanation };
  }
  const eq = ans.find((l) => l[0] === "=")?.slice(2);
  if (!eq) throw new Error(`${where}: missing "= answer"`);
  if (kind === "sa") return { type: "short_answer", question: q, accepted_answers: answers(eq), explanation };
  const blanks = eq.split("|").map(answers);
  if (q.split("___").length - 1 !== blanks.length) throw new Error(`${where}: blanks do not match answers`);
  return { type: "fill_blank", question: q, blanks, explanation };
}

function handle(head: string, body: string, where: string) {
  const text = body.trim();
  if (head === "#overview") return void (overview = text);
  if (head.startsWith("#chapter ")) {
    const [key, title] = head.slice(9).split("|").map((s) => s.trim());
    chapters.push({ key, title, topics: [], exam_questions: [] });
    topic = target = null;
    return;
  }
  if (head === "#exam") return void ((target = chapters[chapters.length - 1].exam_questions), (topic = null));
  if (head === "#book") return void ((target = bookExam), (topic = null));
  if (head.startsWith("#answers ")) {
    topic = chapters.flatMap((c) => c.topics).find((t) => t.key === head.slice(9).trim()) ?? null;
    if (!topic) throw new Error(`${where}: no such topic`);
    target = null;
    return;
  }
  if (head.startsWith("@")) {
    const [key, title, pages] = head.slice(1).split("|").map((s) => s.trim());
    const [a, b] = pages.split("-").map(Number);
    if (!a || !b) throw new Error(`${where}: bad pages "${pages}"`);
    topic = {
      key, title, page_start: a, page_end: b, original_text: null, summary: null,
      explanation: "", key_points: [], terms: [], questions: [],
      content: { matn: null, matn_explanation: null, segments: [], summary: null, pitfalls: [], terms: [], book_questions: [] },
    };
    target = topic.questions;
    chapters[chapters.length - 1].topics.push(topic);
    return;
  }
  const [kind, arg = ""] = head.slice(1).split(/\s+/);
  if (["mcq", "tf", "sa", "fb"].includes(kind)) {
    if (!target) throw new Error(`${where}: question outside a topic or exam`);
    target.push(question(kind, arg, body, where));
    return;
  }
  if (!topic) throw new Error(`${where}: "${head}" outside a topic`);
  if (!text) throw new Error(`${where}: empty ${head}`);
  const c = topic.content;
  if (kind === "bq") {
    const [no, title] = head.slice(4).split("|").map((s) => s.trim());
    if (!/^\d+$/.test(no) || !title) throw new Error(`${where}: :bq needs "<number> | <title>"`);
    bookNumbers.push(Number(no));
    c.book_questions.push({ q: `س ${no}: ${title}`, a: text });
    return;
  }
  const seg = c.segments[c.segments.length - 1];
  if (kind === "mean") topic.explanation = (c.matn_explanation = text) as string;
  else if (kind === "sum") c.summary = text;
  else if (kind === "pit") c.pitfalls = list(text);
  else if (kind === "term") topic.terms = c.terms = pairs(text, "term", "definition");
  else if (kind === "text") c.segments.push({ text, explanation: "", examples: [], note: null });
  else if (kind === "idea") c.segments.push({ text, kind: "idea", explanation: "", examples: [], note: null });
  else if (!seg) throw new Error(`${where}: ${head} before any :text or :idea`);
  else if (kind === "exp") seg.explanation = text;
  else if (kind === "ex") seg.examples = pairs(text, "text", "note");
  else if (kind === "note") seg.note = text.replaceAll("**", ""); // notes are shown as plain text
  else throw new Error(`${where}: unknown block "${head}"`);
}

for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith(".txt")).sort()) {
  let head = "", body: string[] = [], at = 0;
  const flush = () => head && handle(head, body.join("\n"), `${f}:${at}`);
  fs.readFileSync(path.join(DIR, f), "utf8").split("\n").forEach((line, i) => {
    if (/^(#(overview|chapter|exam|book|answers)|@|:[a-z])/.test(line)) {
      flush();
      head = line.trim(); body = []; at = i + 1;
    } else body.push(line);
  });
  flush();
}

const problems: string[] = [];
const keys = new Set<string>();
let prevPage = 0;
for (const ch of chapters) {
  ch.page_start = ch.topics[0]?.page_start;
  for (const t of ch.topics) {
    if (keys.has(t.key)) problems.push(`${t.key}: duplicate key`);
    keys.add(t.key);
    if (t.page_start < prevPage) problems.push(`${t.key}: starts before the previous topic`);
    prevPage = t.page_start;
    if (!t.explanation) problems.push(`${t.key}: no :mean`);
    if (!t.content.summary) problems.push(`${t.key}: no :sum`);
    if (t.questions.length < 4) problems.push(`${t.key}: only ${t.questions.length} questions`);
    t.content.segments.forEach((s, i) => s.explanation || problems.push(`${t.key} passage ${i + 1}: no :exp`));
  }
}

// The book numbers its questions from 1: none may be missing or answered twice.
for (let n = 1; n <= Math.max(0, ...bookNumbers); n++) {
  const k = bookNumbers.filter((x) => x === n).length;
  if (k !== 1) problems.push(`book question ${n}: answered ${k} times`);
}

if (ocrFile) {
  const pages: Array<{ page: number; text: string }> = JSON.parse(fs.readFileSync(ocrFile, "utf8")).pages;
  const norm = (s: string) =>
    s.replace(/[\u064B-\u0652\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[^\u0621-\u064A ]/g, " ").split(/\s+/).filter((w) => w.length > 1);
  for (const ch of chapters)
    for (const t of ch.topics) {
      const words = new Set(pages.filter((p) => p.page >= t.page_start && p.page <= t.page_end).flatMap((p) => norm(p.text)));
      t.content.segments.forEach((s, i) => {
        if (s.kind === "idea") return;
        const w = norm(s.text);
        const miss = w.filter((x) => !words.has(x));
        if (miss.length / w.length > 0.08) problems.push(`${t.key} passage ${i + 1}: ${miss.length}/${w.length} words not on p${t.page_start}-${t.page_end}: ${miss.slice(0, 14).join(" ")}`);
      });
    }
}

const json = JSON.stringify(
  { schema_version: "riwaq-study-v2", language: "ar", volume_number: 1, overview, chapters, book_exam_questions: bookExam },
  null, 1
);
const parsed = parseRiwaqStudyJson(json);
if (!parsed.ok) throw new Error("Invalid package: " + parsed.error);
problems.forEach((p) => console.log("  ! " + p));
fs.writeFileSync(OUT, json + "\n");
console.log(`Wrote ${path.relative(process.cwd(), OUT)}: ${chapters.length} chapters, ${keys.size} topics,`, parsed.summary);
