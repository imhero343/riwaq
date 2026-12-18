import Link from "next/link";
import { asc, sql } from "drizzle-orm";
import { db } from "@/db";
import { books, studyTopics } from "@/db/schema";
import { getCurrentReviewer, isStaff } from "@/lib/review";
import { getAssignedBookIds, getReviewProgress } from "@/lib/review-data";

export const dynamic = "force-dynamic";

export default async function ReviewHomePage() {
  const user = (await getCurrentReviewer())!;
  const bookIds = isStaff(user)
    ? (
        await db
          .select({ id: books.id })
          .from(books)
          .where(sql`exists (select 1 from ${studyTopics} where ${studyTopics.bookId} = ${books.id} and ${studyTopics.explanation} <> '')`)
          .orderBy(asc(books.title))
      ).map((b) => b.id)
    : await getAssignedBookIds(user.id);
  const progress = await getReviewProgress(bookIds);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-bold">أهلاً {user.name}</h1>
        <p className="text-sm text-[var(--text-muted)]">
          راجِع كل موضوع: الشرح والأسئلة. اعتمد الموضوع إذا كان سليماً، أو اكتب ملاحظة بالخطأ وسيُصحَّح ويعود إليك.
        </p>
      </div>

      {progress.length === 0 ? (
        <div className="riwaq-card p-8 text-center text-sm text-[var(--text-muted)]">
          لم يُسند إليك أي كتاب بعد.
        </div>
      ) : (
        <ul className="space-y-3">
          {progress.map((p) => {
            const pct = p.total ? Math.round((p.approved / p.total) * 100) : 0;
            return (
              <li key={p.bookId}>
                <Link
                  href={`/review/books/${p.bookId}`}
                  className="block riwaq-card p-4 sm:p-5 hover:border-[var(--gold)] transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--text-main)]">{p.title}</div>
                      <div className="text-xs text-[var(--text-muted)]">{p.author}</div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-[var(--gold-dark)]">{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--gold)" }} />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span>معتمد {p.approved} من {p.total}</span>
                    {p.needsFix > 0 && <span className="text-amber-700 dark:text-amber-300">يحتاج تصحيح {p.needsFix}</span>}
                    {p.openNotes > 0 && <span>ملاحظات مفتوحة {p.openNotes}</span>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
