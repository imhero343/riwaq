import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { reviewerAssignments } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export const REVIEW_STATUSES = ["pending", "needs_fix", "approved"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export function isReviewStatus(v: unknown): v is ReviewStatus {
  return typeof v === "string" && (REVIEW_STATUSES as readonly string[]).includes(v);
}

export type ReviewUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Admins, editors and reviewers may use the review area. */
export async function getCurrentReviewer(): Promise<ReviewUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  if (user.role === "admin" || user.role === "editor" || user.role === "reviewer") return user;
  return null;
}

export function isStaff(user: ReviewUser) {
  return user.role === "admin" || user.role === "editor";
}

/** Reviewers only see the books assigned to them; staff see every book. */
export async function canReviewBook(user: ReviewUser, bookId: number): Promise<boolean> {
  if (isStaff(user)) return true;
  const [row] = await db
    .select({ id: reviewerAssignments.id })
    .from(reviewerAssignments)
    .where(and(eq(reviewerAssignments.userId, user.id), eq(reviewerAssignments.bookId, bookId)))
    .limit(1);
  return Boolean(row);
}
