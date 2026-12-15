import Link from "next/link";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { books, quizQuestions, reviewNotes, studyChapters, studyTopics, users } from "@/db/schema";
import { NoteStatusButton } from "@/components/admin/note-status-button";

export const dynamic = "force-dynamic";

type StatusFilter = "open" | "resolved" | "all";
type SourceFilter = "all" | "reviewer" | "student";

export default async function AdminNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; source?: string; book?: string }>;
}) {
  const sp = await searchParams;
  const status: StatusFilter = sp.status === "resolved" || sp.status === "all" ? sp.status : "open";
  const source: SourceFilter = sp.source === "reviewer" || sp.source === "student" ? sp.source : "all";
  const bookId = Number(sp.book) || null;

  const where: SQL[] = [];
  if (status !== "all") where.push(eq(reviewNotes.status, status));
  if (source !== "all") where.push(eq(reviewNotes.source, source));
  if (bookId) where.push(eq(reviewNotes.bookId, bookId));

  const rows = await db
    .select({
      id: reviewNotes.id,
      bookId: reviewNotes.bookId,
      bookTitle: books.title,
      topicId: reviewNotes.topicId,
      topicTitle: studyTopics.title,
      topicLanguage: studyTopics.language,
      chapterTitle: studyChapters.title,
      reviewStatus: studyTopics.reviewStatus,
      questionText: quizQuestions.question,
      source: reviewNotes.source,
      quote: reviewNotes.quote,
      body: reviewNotes.body,
      status: reviewNotes.status,
      authorName: users.name,
      createdAt: reviewNotes.createdAt,
    })
    .from(reviewNotes)
    .innerJoin(books, eq(reviewNotes.bookId, books.id))
    .innerJoin(studyTopics, eq(reviewNotes.topicId, studyTopics.id))
    .innerJoin(studyChapters, eq(studyTopics.chapterId, studyChapters.id))
    .leftJoin(quizQuestions, eq(reviewNotes.questionId, quizQuestions.id))
    .leftJoin(users, eq(reviewNotes.authorId, users.id))
    .where(where.length ? and(...where) : undefined)
    .orderBy(status === "open" ? asc(reviewNotes.createdAt) : desc(reviewNotes.createdAt))
    .limit(300);

  const bookCounts = await db
    .select({ id: books.id, title: books.title, open: sql<number>`count(*) filter (where ${reviewNotes.status} = 'open')::int`, total: sql<number>`count(*)::int` })
    .from(reviewNotes)
    .innerJoin(books, eq(reviewNotes.bookId, books.id))
    .groupBy(books.id, books.title)
    .orderBy(asc(books.title));
  const totalOpen = bookCounts.reduce((s, b) => s + b.open, 0);

  const href = (patch: Partial<{ status: string; source: string; book: string | null }>) => {
    const q = new URLSearchParams();
    const next = { status, source, book: bookId ? String(bookId) : null, ...patch };
    if (next.status !== "open") q.set("status", next.status);
    if (next.source !== "all") q.set("source", next.source);
    if (next.book) q.set("book", next.book);
    const s = q.toString();
    return `/admin/notes${s ? `?${s}` : ""}`;
  };
  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs border transition ${
      active
        ? "border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold"
        : "border-[var(--border-soft)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
    }`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-main)]">ملاحظات المراجعة</h1>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          كل ملاحظات الأساتذة وبلاغات الطلاب بمكان واحد ({totalOpen} مفتوحة). افتح الملاحظة لتصحيح الشرح أو السؤال
          مباشرة؛ بعد التعديل يرجع الموضوع إلى الأستاذ ليعتمده من جديد.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["open", "مفتوحة"],
              ["resolved", "عولجت"],
              ["all", "الكل"],
            ] as const
          ).map(([v, l]) => (
            <Link key={v} href={href({ status: v })} className={chip(status === v)}>
              {l}
            </Link>
          ))}
          <span className="w-px bg-[var(--border-soft)] mx-1" />
          {(
            [
              ["all", "كل المصادر"],
              ["reviewer", "الأساتذة"],
              ["student", "بلاغات الطلاب"],
            ] as const
          ).map(([v, l]) => (
            <Link key={v} href={href({ source: v })} className={chip(source === v)}>
              {l}
            </Link>
          ))}
        </div>
        {bookCounts.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            <Link href={href({ book: null })} className={chip(!bookId)}>
              كل الكتب
            </Link>
            {bookCounts.map((b) => (
              <Link key={b.id} href={href({ book: String(b.id) })} className={chip(bookId === b.id)}>
                {b.title} {b.open > 0 && <span className="tabular-nums">({b.open})</span>}
              </Link>
            ))}
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="riwaq-card p-8 text-center text-sm text-[var(--text-muted)]">
          {status === "open" ? "لا توجد ملاحظات مفتوحة. 👌" : "لا توجد ملاحظات."}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((n) => {
            const open = n.status === "open";
            return (
              <li
                key={n.id}
                className={`riwaq-card p-4 space-y-2 ${open ? "border-amber-500/40" : "opacity-70"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 text-xs text-[var(--text-muted)] leading-relaxed">
                    <span className="font-semibold text-[var(--text-main)]">{n.bookTitle}</span>
                    {" · "}
                    {n.chapterTitle} ← {n.topicTitle}
                    {n.topicLanguage !== "ar" && (
                      <span className="ms-1 px-1.5 rounded bg-[var(--pill-soft)] uppercase">{n.topicLanguage}</span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-[10px] px-2 py-0.5 rounded-full ${
                      n.source === "student"
                        ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {n.source === "student" ? "بلاغ طالب" : n.authorName ?? "أستاذ"}
                  </span>
                </div>
                {n.questionText && (
                  <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">سؤال: {n.questionText}</p>
                )}
                {n.quote && (
                  <p className="text-xs border-s-2 border-amber-500 ps-2 text-[var(--text-muted)] line-clamp-3">«{n.quote}»</p>
                )}
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{n.body}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {n.createdAt.toLocaleDateString("ar")}
                    {open ? "" : " · عولجت"}
                  </span>
                  <div className="flex items-center gap-2">
                    <NoteStatusButton id={n.id} status={open ? "open" : "resolved"} />
                    <Link
                      href={`/review/books/${n.bookId}?topic=${n.topicId}&note=${n.id}`}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ backgroundColor: "var(--gold-dark)" }}
                    >
                      افتح وصحّح
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
