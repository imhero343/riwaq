import { notFound } from "next/navigation";
import { canReviewBook, getCurrentReviewer, isStaff } from "@/lib/review";
import { getBookReviewData } from "@/lib/review-data";
import { ReviewWorkspace } from "@/components/review/review-workspace";

export const dynamic = "force-dynamic";

export default async function ReviewBookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ topic?: string }>;
}) {
  const user = (await getCurrentReviewer())!;
  const bookId = Number((await params).id);
  if (!Number.isInteger(bookId) || !(await canReviewBook(user, bookId))) notFound();
  const data = await getBookReviewData(bookId);
  if (!data) notFound();
  const topicParam = Number((await searchParams).topic);

  return (
    <ReviewWorkspace
      data={data}
      initialTopicId={Number.isInteger(topicParam) ? topicParam : null}
      currentUserName={user.name}
      isStaff={isStaff(user)}
    />
  );
}
