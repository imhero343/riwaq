import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  books,
  bookTeachers,
  curriculumNodes,
  lessonVideos,
  quizQuestions,
  scholars,
  sciences,
  studyChapters,
  studyTopics,
} from "@/db/schema";
import { buildHierarchyTree, flattenTreeForSelect } from "@/lib/tree";
import { isLocale, type Locale } from "@/lib/i18n";
import type { BookTeacherView, LessonVideoView, VideoSourceType } from "@/lib/video";
import { BookEditor } from "@/components/admin/book-editor";
import {
  StudyImportPanel,
  type AdminStudyChapterRow,
} from "@/components/admin/study-import-panel";
import {
  BookVideosManager,
  type AdminChapterOption,
  type AdminTopicOption,
} from "@/components/admin/book-videos-manager";

export const dynamic = "force-dynamic";

export default async function AdminEditBookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const bookId = Number(id);
  if (!Number.isInteger(bookId)) notFound();

  const [
    book,
    allNodes,
    allSciences,
    chaptersRows,
    topicsRows,
    questionsRows,
    teachersRows,
    videosRows,
    scholarsDirectoryRows,
  ] = await Promise.all([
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
      .select({
        id: studyTopics.id,
        chapterId: studyTopics.chapterId,
        title: studyTopics.title,
        sortOrder: studyTopics.sortOrder,
      })
      .from(studyTopics)
      .where(eq(studyTopics.bookId, bookId))
      .orderBy(asc(studyTopics.sortOrder), asc(studyTopics.id)),
    db
      .select({
        id: quizQuestions.id,
        chapterId: quizQuestions.chapterId,
        scope: quizQuestions.scope,
        language: quizQuestions.language,
      })
      .from(quizQuestions)
      .where(eq(quizQuestions.bookId, bookId)),
    db
      .select()
      .from(bookTeachers)
      .where(eq(bookTeachers.bookId, bookId))
      .orderBy(asc(bookTeachers.sortOrder), asc(bookTeachers.id)),
    db
      .select()
      .from(lessonVideos)
      .where(eq(lessonVideos.bookId, bookId))
      .orderBy(
        asc(lessonVideos.sortOrder),
        asc(lessonVideos.startSeconds),
        asc(lessonVideos.id)
      ),
    db
      .select({
        id: scholars.id,
        name: scholars.name,
        title: scholars.title,
        role: scholars.role,
        youtubeUrl: scholars.youtubeUrl,
      })
      .from(scholars)
      .orderBy(asc(scholars.sortOrder), asc(scholars.id)),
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

  const chapterTitleById = new Map(chaptersRows.map((c) => [c.id, c.title]));
  const adminChapterOptions: AdminChapterOption[] = chaptersRows.map((c) => ({
    id: c.id,
    title: c.title,
  }));
  const adminTopicOptions: AdminTopicOption[] = topicsRows.map((tp) => ({
    id: tp.id,
    chapterId: tp.chapterId,
    chapterTitle: chapterTitleById.get(tp.chapterId) ?? "",
    title: tp.title,
  }));

  const initialTeachers: BookTeacherView[] = teachersRows.map((tr) => ({
    id: tr.id,
    bookId: tr.bookId,
    scholarId: tr.scholarId,
    name: tr.name,
    title: tr.title,
    bio: tr.bio,
    playlistUrl: tr.playlistUrl,
    sortOrder: tr.sortOrder,
  }));

  const initialVideos: LessonVideoView[] = videosRows.map((v) => ({
    id: v.id,
    bookId: v.bookId,
    teacherId: v.teacherId,
    chapterId: v.chapterId,
    topicId: v.topicId,
    title: v.title,
    sourceType: (v.sourceType === "direct" ? "direct" : "youtube") as VideoSourceType,
    videoUrl: v.videoUrl,
    youtubeId: v.youtubeId,
    startSeconds: v.startSeconds,
    endSeconds: v.endSeconds,
    durationSeconds: v.durationSeconds,
    notes: v.notes,
    sortOrder: v.sortOrder,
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

      <BookVideosManager
        bookId={book.id}
        bookTitle={book.title}
        chapters={adminChapterOptions}
        topics={adminTopicOptions}
        scholarsDirectory={scholarsDirectoryRows}
        initialTeachers={initialTeachers}
        initialVideos={initialVideos}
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
