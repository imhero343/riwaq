import { asc } from "drizzle-orm";
import { db } from "@/db";
import { books, bookTeachers, lessonVideos, scholars } from "@/db/schema";
import { normalizeScholarRole, type ScholarCardView } from "@/lib/scholars";
import { ScholarsManager } from "@/components/admin/scholars-manager";

export const dynamic = "force-dynamic";

export default async function AdminScholarsPage() {
  const [allScholars, allBooks, allBookTeachers, allVideos] = await Promise.all([
    db.select().from(scholars).orderBy(asc(scholars.sortOrder), asc(scholars.id)),
    db.select({ id: books.id, authorScholarId: books.authorScholarId }).from(books),
    db
      .select({
        id: bookTeachers.id,
        bookId: bookTeachers.bookId,
        scholarId: bookTeachers.scholarId,
      })
      .from(bookTeachers),
    db
      .select({ id: lessonVideos.id, teacherId: lessonVideos.teacherId })
      .from(lessonVideos),
  ]);

  const authoredMap = new Map<number, number>();
  for (const b of allBooks) {
    if (b.authorScholarId !== null) {
      authoredMap.set(b.authorScholarId, (authoredMap.get(b.authorScholarId) ?? 0) + 1);
    }
  }

  const vidsByTeacherRow = new Map<number, number>();
  for (const v of allVideos) {
    vidsByTeacherRow.set(v.teacherId, (vidsByTeacherRow.get(v.teacherId) ?? 0) + 1);
  }

  const taughtBooksByScholar = new Map<number, Set<number>>();
  const vidsByScholar = new Map<number, number>();
  for (const bt of allBookTeachers) {
    if (bt.scholarId === null) continue;
    if (!taughtBooksByScholar.has(bt.scholarId)) {
      taughtBooksByScholar.set(bt.scholarId, new Set());
    }
    taughtBooksByScholar.get(bt.scholarId)!.add(bt.bookId);
    vidsByScholar.set(
      bt.scholarId,
      (vidsByScholar.get(bt.scholarId) ?? 0) + (vidsByTeacherRow.get(bt.id) ?? 0)
    );
  }

  const initialScholars: ScholarCardView[] = allScholars.map((sc) => ({
    id: sc.id,
    slug: sc.slug,
    name: sc.name,
    role: normalizeScholarRole(sc.role),
    title: sc.title,
    era: sc.era,
    hawza: sc.hawza,
    bio: sc.bio,
    avatarPath: sc.avatarPath,
    youtubeUrl: sc.youtubeUrl,
    websiteUrl: sc.websiteUrl,
    isFeatured: sc.isFeatured,
    sortOrder: sc.sortOrder,
    authoredBooksCount: authoredMap.get(sc.id) ?? 0,
    taughtBooksCount: taughtBooksByScholar.get(sc.id)?.size ?? 0,
    videosCount: vidsByScholar.get(sc.id) ?? 0,
  }));

  return <ScholarsManager initialScholars={initialScholars} />;
}
