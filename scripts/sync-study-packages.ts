import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import {
  books,
  quizQuestions,
  studyChapters,
  studyTopics,
} from "../src/db/schema";
import { parseRiwaqStudyJson } from "../src/lib/study-schema";
import { importStudyPackageToBook } from "../src/lib/study-import";

async function syncStudyPackages() {
  const pkgDir = path.resolve(process.cwd(), "data/study-packages");
  let files: string[] = [];
  try {
    files = (await fs.readdir(pkgDir))
      .filter((f) => f.endsWith(".json") && f !== "al-tuhfa-al-saniyya.json")
      .sort();
  } catch {
    console.log("No data/study-packages directory yet — skipping.");
    return;
  }

  const filterSlug = process.argv[2] && !process.argv[2].startsWith("-") ? process.argv[2] : null;
  const force = process.argv.includes("--force");
  if (filterSlug) {
    files = files.filter((f) => f === `${filterSlug}.json`);
  }

  let synced = 0;
  let skipped = 0;

  for (const file of files) {
    const slug = file.replace(/\.json$/, "");
    const raw = await fs.readFile(path.join(pkgDir, file), "utf8");
    const parsed = parseRiwaqStudyJson(raw);
    if (!parsed.ok) {
      throw new Error(`Invalid study package ${file}: ${parsed.error}`);
    }

    const [book] = await db
      .select({
        id: books.id,
        studyOverview: books.studyOverview,
      })
      .from(books)
      .where(eq(books.slug, slug))
      .limit(1);

    if (!book) {
      console.warn(`Book slug "${slug}" not found in DB — skipping ${file}`);
      continue;
    }

    const lang = parsed.data.language ?? "ar";

    // Idempotency check: skip if DB already matches exact chapter/topic/question counts + overview
    if (!force) {
      const [chRows, tpRows, qRows] = await Promise.all([
        db
          .select({ id: studyChapters.id })
          .from(studyChapters)
          .where(and(eq(studyChapters.bookId, book.id), eq(studyChapters.language, lang))),
        db
          .select({ id: studyTopics.id })
          .from(studyTopics)
          .where(and(eq(studyTopics.bookId, book.id), eq(studyTopics.language, lang))),
        db
          .select({ id: quizQuestions.id })
          .from(quizQuestions)
          .where(and(eq(quizQuestions.bookId, book.id), eq(quizQuestions.language, lang))),
      ]);

      const overviewMatches =
        !parsed.data.overview?.trim() ||
        lang !== "ar" ||
        book.studyOverview?.trim() === parsed.data.overview.trim();

      if (
        overviewMatches &&
        chRows.length === parsed.summary.chaptersCount &&
        tpRows.length === parsed.summary.topicsCount &&
        qRows.length === parsed.summary.questionsCount
      ) {
        skipped++;
        continue;
      }
    }

    const res = await importStudyPackageToBook(book.id, parsed.data, "replace", lang);
    console.log(
      `  ✓ Imported ${slug} (${res.language}): ${res.chaptersAdded} chapters, ${res.topicsAdded} topics, ${res.questionsAdded} questions`
    );
    synced++;
  }

  console.log(
    `Study packages synced cleanly: ${synced} imported/updated, ${skipped} already up-to-date.`
  );
}

syncStudyPackages()
  .catch((err) => {
    console.error("Sync study packages error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
