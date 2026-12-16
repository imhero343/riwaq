import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { bookVolumes, books } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getFileUrl } from "@/lib/files";
import { getServerLocale } from "@/lib/i18n-server";
import { localizeBook } from "@/lib/i18n";
import { BookReader } from "@/components/reader/book-reader";
import { canPublish, getShare, listClassShares, listPublishedShares, type ShareInfo } from "@/lib/shares";
import { isTeacher } from "@/lib/roles";
import { pool } from "@/db";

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
  searchParams: Promise<{ v?: string; page?: string; share?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const book = await loadBook(slug);
  if (!book) notFound();

  const vols = await db
    .select({ id: bookVolumes.id, title: bookVolumes.title, pdfPath: bookVolumes.pdfPath, pdfSizeBytes: bookVolumes.pdfSizeBytes })
    .from(bookVolumes)
    .where(eq(bookVolumes.bookId, book.id))
    .orderBy(asc(bookVolumes.sortOrder), asc(bookVolumes.volumeNumber), asc(bookVolumes.id));
  const volumes = vols
    .map((v) => ({ id: v.id, title: v.title, pdfUrl: getFileUrl(v.pdfPath) ?? "", pdfSizeBytes: v.pdfSizeBytes }))
    .filter((v) => v.pdfUrl);
  if (!volumes.length) notFound();

  // A shared link opens the volume it was made on (and the right book, if the slug differs).
  const share = sp.share ? await getShare(sp.share) : null;
  if (share && share.bookSlug !== book.slug) {
    redirect(`/books/${share.bookSlug}/read?share=${encodeURIComponent(share.token)}`);
  }
  const wanted = share ? share.volumeId : Number(sp.v);
  const volume = volumes.find((v) => v.id === wanted) ?? volumes[0];
  const page = Number(sp.page);
  const me = await getCurrentUser();
  const [published, classShares, myClasses] = await Promise.all([
    listPublishedShares([volume.id]),
    me ? listClassShares(me.id, [volume.id]) : Promise.resolve([]),
    me && isTeacher(me.role)
      ? pool
          .query<{ id: number; name: string }>(`SELECT id, name FROM classes WHERE teacher_id = $1 ORDER BY created_at DESC`, [me.id])
          .then((r) => r.rows)
      : Promise.resolve([]),
  ]);
  const toPublic = (sh: ShareInfo) => ({
    token: sh.token,
    ownerName: sh.ownerName,
    volumeId: sh.volumeId,
    pageFrom: sh.pageFrom,
    pageTo: sh.pageTo,
    kinds: sh.kinds,
    title: sh.title,
    published: sh.published,
    className: sh.className,
  });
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
      initialShareToken={share?.token ?? null}
      publishedShares={published.map(toPublic)}
      classShares={classShares.map(toPublic)}
      myClasses={myClasses}
      canPublish={me ? canPublish(me) : false}
    />
  );
}
