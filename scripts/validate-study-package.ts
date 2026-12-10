import fs from "fs/promises";
import path from "path";
import { parseRiwaqStudyJson } from "../src/lib/study-schema";
import { normalizeArabic } from "../src/lib/arabic";

interface ManifestVolume {
  volumeNumber: number;
  title: string;
  pageCount: number;
}
interface ManifestEntry {
  coverUrl: string | null;
  volumes: ManifestVolume[];
}

interface OcrPage {
  page: number;
  text: string;
  charCount: number;
}
interface OcrFile {
  slug: string;
  volumeNumber: number;
  pageCount: number;
  pages: OcrPage[];
}

interface ValidationReport {
  slug: string;
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    chapters: number;
    topics: number;
    questions: number;
    byType: Record<"mcq" | "true_false" | "fill_blank" | "short_answer", number>;
    volumesCovered: number[];
    totalVolumes: number;
    groundedTopics: number;
    checkedGroundTopics: number;
  };
}

function tokenizeArabic(s: string): string[] {
  return normalizeArabic(s)
    .replace(/[^\u0600-\u06FF0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

async function loadOcrVolume(
  slug: string,
  volNum: number
): Promise<OcrFile | null> {
  const p = `/tmp/riwaq-ocr/${slug}-v${volNum}.json`;
  try {
    return JSON.parse(await fs.readFile(p, "utf8")) as OcrFile;
  } catch {
    return null;
  }
}

async function validateSlug(
  slug: string,
  manifest: Record<string, ManifestEntry>
): Promise<ValidationReport> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const pkgPath = path.resolve(
    process.cwd(),
    `data/study-packages/${slug}.json`
  );

  let rawJson: string;
  try {
    rawJson = await fs.readFile(pkgPath, "utf8");
  } catch {
    return {
      slug,
      ok: false,
      errors: [`File not found: ${pkgPath}`],
      warnings: [],
      stats: {
        chapters: 0,
        topics: 0,
        questions: 0,
        byType: { mcq: 0, true_false: 0, fill_blank: 0, short_answer: 0 },
        volumesCovered: [],
        totalVolumes: 0,
        groundedTopics: 0,
        checkedGroundTopics: 0,
      },
    };
  }

  // Rule 1: Strict Zod + blank/short_answer schema check
  const parsed = parseRiwaqStudyJson(rawJson);
  if (!parsed.ok) {
    return {
      slug,
      ok: false,
      errors: [`[Rule 1 Schema] ${parsed.error}`],
      warnings: [],
      stats: {
        chapters: 0,
        topics: 0,
        questions: 0,
        byType: { mcq: 0, true_false: 0, fill_blank: 0, short_answer: 0 },
        volumesCovered: [],
        totalVolumes: 0,
        groundedTopics: 0,
        checkedGroundTopics: 0,
      },
    };
  }

  const pkg = parsed.data;
  const volPageMap = new Map<number, number>();
  if (slug === "al-tuhfa-al-saniyya") {
    volPageMap.set(1, 183);
  } else if (manifest[slug]) {
    for (const v of manifest[slug].volumes) {
      volPageMap.set(v.volumeNumber, v.pageCount);
    }
  }

  // Preload local OCR JSON if present for Rule 3 (Grounding check)
  const ocrByVol = new Map<number, OcrFile>();
  for (const volNum of volPageMap.keys()) {
    const ocr = await loadOcrVolume(slug, volNum);
    if (ocr) ocrByVol.set(volNum, ocr);
  }

  if (!pkg.overview || pkg.overview.trim().length < 60) {
    errors.push("[Rule 9 Pedagogy] overview is missing or too short (< 60 chars)");
  }

  const volumesCovered = new Set<number>();
  const lastPageByVol = new Map<number, number>();
  const seenQuestions = new Set<string>();
  const seenTopicTitles = new Set<string>();
  const mcqIndexHist = [0, 0, 0, 0];
  let totalMcq = 0;
  let groundedTopics = 0;
  let checkedGroundTopics = 0;

  const checkQuestionCommon = (
    q: (typeof pkg.book_exam_questions)[number],
    loc: string
  ) => {
    const normQ = normalizeArabic(q.question);
    if (seenQuestions.has(normQ)) {
      errors.push(`[Rule 10 Duplicate] Duplicate question at ${loc}: "${q.question.slice(0, 60)}"`);
    }
    seenQuestions.add(normQ);

    if (!q.explanation || q.explanation.trim().length < 15) {
      errors.push(`[Rule 6-8 Explanation] Missing or too short explanation at ${loc}`);
    }

    if (q.type === "mcq") {
      totalMcq++;
      if (q.options.length !== 4) {
        errors.push(`[Rule 6 MCQ] Must have exactly 4 options at ${loc} (got ${q.options.length})`);
      }
      const uniqueOpts = new Set(q.options.map((o) => normalizeArabic(o)));
      if (uniqueOpts.size !== q.options.length) {
        errors.push(`[Rule 6 MCQ] Duplicate options detected at ${loc}`);
      }
      if (q.correct_index >= 0 && q.correct_index < 4) {
        mcqIndexHist[q.correct_index]++;
      }
    }

    if (q.type === "short_answer") {
      const answers = q.accepted_answers ?? (q.correct_answer ? [q.correct_answer] : []);
      if (answers.length === 0) {
        errors.push(`[Rule 8 ShortAnswer] Empty accepted_answers at ${loc}`);
      }
      for (const a of answers) {
        if (a.trim().split(/\s+/).length > 7) {
          warnings.push(`[Rule 8 ShortAnswer] Long accepted answer (>7 words) at ${loc}: "${a}"`);
        }
      }
    }
  };

  for (let ci = 0; ci < pkg.chapters.length; ci++) {
    const ch = pkg.chapters[ci];
    const chVol = ch.volume_number ?? pkg.volume_number ?? 1;
    volumesCovered.add(chVol);
    const maxPages = volPageMap.get(chVol);

    if (!maxPages) {
      errors.push(`[Rule 2 Pages] Chapter ${ci + 1} references unknown volume_number=${chVol}`);
    }
    if (!ch.page_start) {
      errors.push(`[Rule 2 Pages] Chapter ${ci + 1} ("${ch.title}") is missing page_start`);
    } else if (maxPages && (ch.page_start < 1 || ch.page_start > maxPages)) {
      errors.push(`[Rule 2 Pages] Chapter ${ci + 1} page_start=${ch.page_start} outside v${chVol} bounds [1..${maxPages}]`);
    }

    if (!ch.summary || ch.summary.trim().length < 30) {
      errors.push(`[Rule 9 Pedagogy] Chapter ${ci + 1} summary missing or too short`);
    }

    // Rule 5: Chapter exam check
    if (ch.exam_questions.length < 4) {
      errors.push(`[Rule 5 ChapterExam] Chapter ${ci + 1} ("${ch.title}") has only ${ch.exam_questions.length} exam_questions (min 4)`);
    }
    const chExamTypes = new Set(ch.exam_questions.map((q) => q.type));
    if (chExamTypes.size < 3) {
      warnings.push(`[Rule 5 ChapterExam] Chapter ${ci + 1} exam uses only ${chExamTypes.size} question types`);
    }
    ch.exam_questions.forEach((q, qi) =>
      checkQuestionCommon(q, `Ch${ci + 1}.exam[${qi + 1}]`)
    );

    for (let ti = 0; ti < ch.topics.length; ti++) {
      const tp = ch.topics[ti];
      const loc = `Ch${ci + 1}.T${ti + 1} ("${tp.title}")`;

      const normTitle = normalizeArabic(tp.title);
      if (seenTopicTitles.has(normTitle)) {
        warnings.push(`[Rule 10 Duplicate] Repeated topic title: ${loc}`);
      }
      seenTopicTitles.add(normTitle);

      // Rule 2: Topic page bounds & monotonicity
      if (!tp.page_start || !tp.page_end) {
        errors.push(`[Rule 2 Pages] Missing page_start/page_end at ${loc}`);
      } else {
        if (tp.page_start > tp.page_end) {
          errors.push(`[Rule 2 Pages] page_start (${tp.page_start}) > page_end (${tp.page_end}) at ${loc}`);
        }
        if (maxPages && (tp.page_start < 1 || tp.page_end > maxPages)) {
          errors.push(`[Rule 2 Pages] [${tp.page_start}-${tp.page_end}] out of v${chVol} bounds [1..${maxPages}] at ${loc}`);
        }
        const prevEnd = lastPageByVol.get(chVol) ?? 0;
        if (tp.page_start < prevEnd - 3) {
          warnings.push(`[Rule 2 Order] Non-monotonic page_start (${tp.page_start} after ${prevEnd}) in v${chVol} at ${loc}`);
        }
        lastPageByVol.set(chVol, Math.max(prevEnd, tp.page_end));

        // Rule 3: Real OCR text grounding check (window +-2 pages around [page_start, page_end])
        const ocr = ocrByVol.get(chVol);
        if (ocr) {
          checkedGroundTopics++;
          const winStart = Math.max(1, tp.page_start - 2);
          const winEnd = Math.min(ocr.pageCount, tp.page_end + 2);
          const windowText = normalizeArabic(
            ocr.pages
              .filter((p) => p.page >= winStart && p.page <= winEnd)
              .map((p) => p.text)
              .join(" ")
          );
          const probeWords = Array.from(
            new Set([
              ...tokenizeArabic(tp.title),
              ...tokenizeArabic(tp.original_text ?? ""),
              ...tp.terms.flatMap((t) => tokenizeArabic(t.term)),
            ])
          );
          const hits = probeWords.filter((w) => windowText.includes(w));
          const ratio = probeWords.length > 0 ? hits.length / probeWords.length : 1;
          if (hits.length >= 2 || ratio >= 0.25) {
            groundedTopics++;
          } else {
            warnings.push(
              `[Rule 3 Grounding] Low OCR lexical match (${hits.length}/${probeWords.length}) on v${chVol} p.${tp.page_start}-${tp.page_end} at ${loc}`
            );
          }
        }
      }

      // Rule 5: All 4 question types per topic
      const qTypes = new Set(tp.questions.map((q) => q.type));
      if (tp.questions.length < 4) {
        errors.push(`[Rule 5 Questions] Only ${tp.questions.length} questions at ${loc} (min 4)`);
      }
      for (const reqType of ["mcq", "true_false", "fill_blank", "short_answer"] as const) {
        if (!qTypes.has(reqType)) {
          errors.push(`[Rule 5 Types] Missing question type '${reqType}' at ${loc}`);
        }
      }
      tp.questions.forEach((q, qi) => checkQuestionCommon(q, `${loc}.Q${qi + 1}`));

      // Rule 9: Rich Hawza pedagogy
      if (!tp.summary || tp.summary.trim().length < 30) {
        errors.push(`[Rule 9 Pedagogy] Missing or short summary at ${loc}`);
      }
      if (tp.explanation.trim().length < 400) {
        errors.push(`[Rule 9 Pedagogy] Explanation too short (${tp.explanation.trim().length} chars, min 400) at ${loc}`);
      }
      if (!tp.explanation.includes("###")) {
        errors.push(`[Rule 9 Pedagogy] Explanation missing structured ### Markdown subheadings at ${loc}`);
      }
      if (tp.key_points.length < 3) {
        errors.push(`[Rule 9 Pedagogy] Needs at least 3 key_points (got ${tp.key_points.length}) at ${loc}`);
      }
      if (tp.terms.length < 2) {
        errors.push(`[Rule 9 Pedagogy] Needs at least 2 glossary terms (got ${tp.terms.length}) at ${loc}`);
      }
    }
  }

  // Rule 4: Volume coverage check
  for (const volNum of volPageMap.keys()) {
    if (!volumesCovered.has(volNum)) {
      errors.push(`[Rule 4 Coverage] Volume ${volNum} has ZERO chapters covered!`);
    }
  }

  // Rule 5: Book comprehensive exam check
  if (pkg.book_exam_questions.length < 12) {
    errors.push(`[Rule 5 BookExam] book_exam_questions has only ${pkg.book_exam_questions.length} questions (min 12)`);
  }
  const bookExamTypes = new Set(pkg.book_exam_questions.map((q) => q.type));
  if (bookExamTypes.size < 4) {
    errors.push(`[Rule 5 BookExam] book_exam_questions must span all 4 question types (got ${bookExamTypes.size})`);
  }
  pkg.book_exam_questions.forEach((q, qi) =>
    checkQuestionCommon(q, `BookExam[${qi + 1}]`)
  );

  // Rule 6: MCQ correct_index distribution balance
  if (totalMcq >= 8) {
    const maxShare = Math.max(...mcqIndexHist) / totalMcq;
    if (maxShare > 0.55) {
      errors.push(
        `[Rule 6 MCQ Balance] Unbalanced correct_index distribution [${mcqIndexHist.join(", ")}] (max share ${(maxShare * 100).toFixed(0)}% > 55%)`
      );
    }
  }

  // Rule 3 aggregate grounding check
  if (checkedGroundTopics >= 4 && groundedTopics / checkedGroundTopics < 0.75) {
    errors.push(
      `[Rule 3 Grounding] Too many topics failed OCR grounding (${groundedTopics}/${checkedGroundTopics} < 75%) — double-check PDF page mapping!`
    );
  }

  return {
    slug,
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      chapters: parsed.summary.chaptersCount,
      topics: parsed.summary.topicsCount,
      questions: parsed.summary.questionsCount,
      byType: parsed.summary.byType,
      volumesCovered: Array.from(volumesCovered).sort((a, b) => a - b),
      totalVolumes: volPageMap.size,
      groundedTopics,
      checkedGroundTopics,
    },
  };
}

async function main() {
  const args = process.argv.slice(2);
  const manifestPath = path.resolve(process.cwd(), "data/hawza-pdf-manifest.json");
  const manifest: Record<string, ManifestEntry> = JSON.parse(
    await fs.readFile(manifestPath, "utf8")
  );

  let slugs: string[] = [];
  if (args.includes("--all") || args.length === 0) {
    const dir = path.resolve(process.cwd(), "data/study-packages");
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json")).sort();
    slugs = files.map((f) => f.replace(/\.json$/, ""));
  } else {
    slugs = args.filter((a) => !a.startsWith("--"));
  }

  let allPassed = true;
  for (const slug of slugs) {
    const rep = await validateSlug(slug, manifest);
    const badge = rep.ok ? "✅ PASS" : "❌ FAIL";
    const bt = rep.stats.byType;
    const groundStr =
      rep.stats.checkedGroundTopics > 0
        ? ` | OCR-grounded ${rep.stats.groundedTopics}/${rep.stats.checkedGroundTopics}`
        : "";
    console.log(
      `${badge}  ${slug.padEnd(32)}  ${rep.stats.chapters}ch / ${rep.stats.topics}tp / ${rep.stats.questions}q (mcq:${bt.mcq} tf:${bt.true_false} fb:${bt.fill_blank} sa:${bt.short_answer}) | vols ${rep.stats.volumesCovered.length}/${rep.stats.totalVolumes}${groundStr}`
    );
    for (const e of rep.errors) console.log(`    ERROR: ${e}`);
    for (const w of rep.warnings.slice(0, 6)) console.log(`    WARN:  ${w}`);
    if (rep.warnings.length > 6) {
      console.log(`    WARN:  ... and ${rep.warnings.length - 6} more warnings`);
    }
    if (!rep.ok) allPassed = false;
  }

  if (!allPassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
