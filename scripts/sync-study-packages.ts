import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { books } from "../src/db/schema";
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
      .select({ id: books.id, hashes: books.studyPackageHashes })
      .from(books)
      .where(eq(books.slug, slug))
      .limit(1);

    if (!book) {
      console.warn(`Book slug "${slug}" not found in DB — skipping ${file}`);
      continue;
    }

    const lang = parsed.data.language ?? "ar";
    // Only touch the database when the package file itself changed.
    const hash = crypto.createHash("sha256").update(raw).digest("hex");
    if (!force && book.hashes?.[lang] === hash) {
      skipped++;
      continue;
    }

    // Syncs in place: ids, student progress, lecture links and locked
    // (edited / reviewed) content are preserved.
    const res = await importStudyPackageToBook(book.id, parsed.data, "replace", lang);
    await db
      .update(books)
      .set({ studyPackageHashes: { ...(book.hashes ?? {}), [lang]: hash } })
      .where(eq(books.id, book.id));
    console.log(
      `  ✓ Synced ${slug} (${res.language}): ${res.inserted} new, ${res.updated} updated, ${res.removed} removed, ${res.lockedKept} locked kept`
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
