import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookVolumes, books } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getFileUrl } from "@/lib/files";
import { getServerLocale } from "@/lib/i18n-server";
import { localizeBook } from "@/lib/i18n";
import { BookReader } from "@/components/reader/book-reader";

export const dynamic = "force-dynamic";

async function loadBook(slug: string) {
  const [book] = await db.select().from(books).where(eq(books.slug, decodeURIComponent(slug))).limit(1);
  return book ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const book = await loadBook((await params).slug);
  if (!book) return {};
  const lb = localizeBook(book, await getServerLocale());
  return { title: lb.title, robots: { index: false } };
}

export default async function ReadPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ v?: string; page?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const book = await loadBook(slug);
  if (!book) notFound();

  const vols = await db
    .select({ id: bookVolumes.id, title: bookVolumes.title, pdfPath: bookVolumes.pdfPath })
    .from(bookVolumes)
    .where(eq(bookVolumes.bookId, book.id))
    .orderBy(asc(bookVolumes.sortOrder), asc(bookVolumes.volumeNumber), asc(bookVolumes.id));
  const volumes = vols
    .map((v) => ({ id: v.id, title: v.title, pdfUrl: getFileUrl(v.pdfPath) ?? "" }))
    .filter((v) => v.pdfUrl);
  if (!volumes.length) notFound();

  const wanted = Number(sp.v);
  const volume = volumes.find((v) => v.id === wanted) ?? volumes[0];
  const page = Number(sp.page);
  const me = await getCurrentUser();
  const lb = localizeBook(book, await getServerLocale());

  return (
    <BookReader
      key={volume.id}
      bookSlug={book.slug}
      bookTitle={lb.title}
      volumes={volumes}
      volumeId={volume.id}
      initialPage={Number.isInteger(page) && page > 0 ? page : null}
      user={me ? { id: me.id, name: me.name } : null}
    />
  );
}
