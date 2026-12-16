import "dotenv/config";
import fs from "fs/promises";
import path from "path";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/db";
import { books, bookVolumes } from "../src/db/schema";

/**
 * Sets al-Tuhfa's book metadata and PDF volume. Its study content now lives in
 * data/study-packages/al-tuhfa-al-saniyya.json (built from data/study-drafts by
 * scripts/build-tuhfa-package.ts) and is imported by sync-study-packages.
 */
async function main() {
  // Locate the book and attach the real PDF + cover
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

}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
