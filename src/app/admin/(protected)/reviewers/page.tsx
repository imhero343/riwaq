import { asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, reviewerAssignments, scholars, studyTopics, users } from "@/db/schema";
import { getReviewProgress } from "@/lib/review-data";
import { ReviewersManager } from "@/components/admin/reviewers-manager";

export const dynamic = "force-dynamic";

export default async function AdminReviewersPage() {
  const reviewers = await db
    .select({ id: users.id, name: users.name, email: users.email, phone: users.phone, scholarId: users.scholarId })
    .from(users)
    .where(eq(users.role, "reviewer"))
    .orderBy(asc(users.name));
  const assignments = reviewers.length
    ? await db
        .select({ userId: reviewerAssignments.userId, bookId: reviewerAssignments.bookId })
        .from(reviewerAssignments)
        .where(inArray(reviewerAssignments.userId, reviewers.map((r) => r.id)))
    : [];
  // Only books that have study content can be reviewed.
  const studyBooks = await db
    .select({ id: books.id, title: books.title })
    .from(books)
    .where(sql`exists (select 1 from ${studyTopics} where ${studyTopics.bookId} = ${books.id})`)
    .orderBy(asc(books.title));
  const progress = await getReviewProgress(studyBooks.map((b) => b.id));
  const scholarRows = await db
    .select({ id: scholars.id, name: scholars.name })
    .from(scholars)
    .orderBy(asc(scholars.name));

  return (
    <ReviewersManager
      reviewers={reviewers.map((r) => ({
        ...r,
        email: r.email ?? "",
        phone: r.phone ?? "",
        bookIds: assignments.filter((a) => a.userId === r.id).map((a) => a.bookId),
      }))}
      books={studyBooks}
      progress={progress}
      scholars={scholarRows}
    />
  );
}
