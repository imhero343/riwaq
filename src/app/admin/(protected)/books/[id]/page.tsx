import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  books,
  curriculumNodes,
  quizQuestions,
  sciences,
  studyChapters,
  studyTopics,
} from "@/db/schema";
import { buildHierarchyTree, flattenTreeForSelect } from "@/lib/tree";
import { isLocale, type Locale } from "@/lib/i18n";
import { BookEditor } from "@/components/admin/book-editor";
import {
  StudyImportPanel,
  type AdminStudyChapterRow,
} from "@/components/admin/study-import-panel";

export const dynamic = "force-dynamic";

export default async function AdminEditBookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) notFound();

  const [book, allNodes, allSciences, chaptersRows, topicsRows, questionsRows] =
    await Promise.all([
      db.query.books.findFirst({
        where: eq(books.id, bookId),
        with: { volumes: true, supplements: true, nodeBooks: true },
      }),
      db
        .select()
        .from(curriculumNodes)
        .orderBy(asc(curriculumNodes.sortOrder), asc(curriculumNodes.id)),
      db
        .select({ id: sciences.id, name: sciences.name })
        .from(sciences)
        .orderBy(asc(sciences.sortOrder)),
      db
        .select()
        .from(studyChapters)
        .where(eq(studyChapters.bookId, bookId))
        .orderBy(asc(studyChapters.sortOrder), asc(studyChapters.id)),
      db
        .select({ id: studyTopics.id, chapterId: studyTopics.chapterId })
        .from(studyTopics)
        .where(eq(studyTopics.bookId, bookId)),
      db
        .select({
          id: quizQuestions.id,
          chapterId: quizQuestions.chapterId,
          scope: quizQuestions.scope,
          language: quizQuestions.language,
        })
        .from(quizQuestions)
        .where(eq(quizQuestions.bookId, bookId)),
    ]);

  if (!book) notFound();

  const treeOptions = flattenTreeForSelect(buildHierarchyTree(allNodes, []));
  const initialChapters: AdminStudyChapterRow[] = chaptersRows.map((ch) => ({
    id: ch.id,
    language: isLocale(ch.language) ? ch.language : "ar",
    title: ch.title,
    pageStart: ch.pageStart,
    topicsCount: topicsRows.filter((t) => t.chapterId === ch.id).length,
    questionsCount: questionsRows.filter((q) => q.chapterId === ch.id).length,
  }));

  const bookLevelQuestionsByLang: Record<Locale, number> = {
    ar: questionsRows.filter((q) => q.scope === "book" && q.language === "ar").length,
    fa: questionsRows.filter((q) => q.scope === "book" && q.language === "fa").length,
    en: questionsRows.filter((q) => q.scope === "book" && q.language === "en").length,
  };

  return (
    <div className="space-y-6">
      <BookEditor
        book={{
          ...book,
          nodeIds: book.nodeBooks.map((nb) => nb.nodeId),
        }}
        treeOptions={treeOptions}
        sciences={allSciences}
      />

      <StudyImportPanel
        bookId={book.id}
        bookSlug={book.slug}
        initialChapters={initialChapters}
        bookLevelQuestionsByLang={bookLevelQuestionsByLang}
      />
    </div>
  );
}
