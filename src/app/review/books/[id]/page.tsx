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
  searchParams: Promise<{ topic?: string; note?: string }>;
}) {
  const user = (await getCurrentReviewer())!;
  const bookId = Number((await params).id);
  if (!Number.isInteger(bookId) || !(await canReviewBook(user, bookId))) notFound();
  const data = await getBookReviewData(bookId);
  if (!data) notFound();
  const sp = await searchParams;
  const topicParam = Number(sp.topic);
  const noteParam = Number(sp.note);

  return (
    <ReviewWorkspace
      data={data}
      initialTopicId={Number.isInteger(topicParam) ? topicParam : null}
      initialNoteId={Number.isInteger(noteParam) && noteParam > 0 ? noteParam : null}
      currentUserName={user.name}
      isStaff={isStaff(user)}
    />
  );
}
