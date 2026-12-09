import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { books, bookVolumes, studyChapters } from "../src/db/schema";
import { parseRiwaqStudyJson } from "../src/lib/study-schema";
import { importStudyPackageToBook } from "../src/lib/study-import";
import { CHAPTERS_1_TO_3 } from "./tuhfa/chapters-1-3";
import { CHAPTERS_4_TO_6 } from "./tuhfa/chapters-4-6";
import { CHAPTERS_7_TO_9, TUHFA_BOOK_EXAM_QUESTIONS } from "./tuhfa/chapters-7-9";

async function main() {
  const studyPackage = {
    schema_version: "riwaq-study-v1",
    volume_number: 1,
    overview:
      "كتاب «التحفة السنية بشرح المقدمة الآجرومية» للشيخ محمد محيي الدين عبد الحميد — شرح منهجي ميسّر ومتكامل لكامل أبواب النحو التأسيسي في المقدمات الحوزوية (من الكلام والإعراب والعلامات حتى الأفعال والمرفوعات والتوابع والمنصوبات والمخفوضات)، مع ربط دقيق بكل صفحة من النسخة المصورة (183 صفحة) واختبارات شاملة بأنواعها الأربعة.",
    chapters: [...CHAPTERS_1_TO_3, ...CHAPTERS_4_TO_6, ...CHAPTERS_7_TO_9],
    book_exam_questions: [...TUHFA_BOOK_EXAM_QUESTIONS],
  };

  const jsonString = JSON.stringify(studyPackage, null, 2);
  const parsed = parseRiwaqStudyJson(jsonString);
  if (!parsed.ok) {
    console.error("VALIDATION FAILED:", parsed.error);
    process.exit(1);
  }

  console.log("Validation passed!", parsed.summary);

  const ifEmptyOnly = process.argv.includes("--if-empty");

  // 1. Save downloadable reference JSON package (skip disk write in CI/cloud --if-empty mode)
  if (!ifEmptyOnly) {
    const outPath = path.resolve(
      process.cwd(),
      "data/study-packages/al-tuhfa-al-saniyya.json"
    );
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, jsonString, "utf8");
    console.log("Saved JSON package:", outPath);
  }

  // 2. Locate book in DB & attach real PDF + cover
  const [book] = await db
    .select()
    .from(books)
    .where(eq(books.slug, "al-tuhfa-al-saniyya"))
    .limit(1);

  if (!book) {
    throw new Error("Book al-tuhfa-al-saniyya not found in DB");
  }

  const pdfAbs = path.resolve(
    process.cwd(),
    "public/uploads/books/al-tuhfa-al-saniyya.pdf"
  );
  const pdfStat = await fs.stat(pdfAbs);

  await db
    .update(books)
    .set({
      coverPath: "/uploads/covers/al-tuhfa-al-saniyya.jpg",
      investigator: "طبعة وزارة الأوقاف والشؤون الإسلامية — قطر",
      description:
        "أشهر وأيسر الشروح المنهجية للمقدمة الآجرومية في تأسيس علم النحو لطلبة المقدمات؛ يغطي كامل أبواب النحو التأسيسي مع الأمثلة والشواهد والأسئلة والتمرينات.",
      isFeatured: true,
      updatedAt: new Date(),
    })
    .where(eq(books.id, book.id));

  const existingVols = await db
    .select()
    .from(bookVolumes)
    .where(eq(bookVolumes.bookId, book.id));

  if (existingVols.length > 0) {
    await db
      .update(bookVolumes)
      .set({
        title: "الكتاب كاملاً — طبعة وزارة الأوقاف (183 صفحة)",
        pdfPath: "/uploads/books/al-tuhfa-al-saniyya.pdf",
        pdfSizeBytes: pdfStat.size,
        pageCount: 183,
      })
      .where(eq(bookVolumes.id, existingVols[0].id));
  } else {
    await db.insert(bookVolumes).values({
      bookId: book.id,
      volumeNumber: 1,
      title: "الكتاب كاملاً — طبعة وزارة الأوقاف (183 صفحة)",
      pdfPath: "/uploads/books/al-tuhfa-al-saniyya.pdf",
      pdfSizeBytes: pdfStat.size,
      pageCount: 183,
      sortOrder: 1,
    });
  }

  // 3. Import entire Study Mode content into PostgreSQL
  if (ifEmptyOnly) {
    const existing = await db
      .select({ id: studyChapters.id })
      .from(studyChapters)
      .where(eq(studyChapters.bookId, book.id))
      .limit(1);
    if (existing.length > 0) {
      console.log("Al-Tuhfa study chapters already exist; skipping re-import (--if-empty).");
      return;
    }
  }
  const stats = await importStudyPackageToBook(book.id, parsed.data, "replace");
  console.log("Imported into DB for bookId=" + book.id, stats);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
