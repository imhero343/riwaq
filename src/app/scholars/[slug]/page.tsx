import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ExternalLink,
  Globe,
  GraduationCap,
  MapPin,
  Video,
} from "lucide-react";
import { db } from "@/db";
import {
  books,
  bookTeachers,
  lessonAudios,
  lessonVideos,
  scholars,
  studyTopics,
} from "@/db/schema";
import { getFileUrl } from "@/lib/files";
import { getServerLocale } from "@/lib/i18n-server";
import { localizeBook, localizeScience } from "@/lib/i18n";
import {
  normalizeScholarRole,
  SCHOLAR_ROLE_LABELS,
} from "@/lib/scholars";
import type { VideoSourceType } from "@/lib/video";
import { BookCard, type BookCardData } from "@/components/book-card";
import {
  ScholarLecturesSection,
  type ScholarTaughtCourseView,
} from "@/components/scholar-lectures-section";
import { topicHasStudyText } from "@/lib/study-flags";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [scholar] = await db
    .select({ name: scholars.name, title: scholars.title, bio: scholars.bio })
    .from(scholars)
    .where(eq(scholars.slug, decodeURIComponent(slug)))
    .limit(1);

  if (!scholar) return {};
  return {
    title: `${scholar.name} — المؤلفون والأساتذة`,
    description: scholar.bio ?? scholar.title ?? undefined,
  };
}

export default async function ScholarProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);

  const [locale, scholar] = await Promise.all([
    getServerLocale(),
    db.query.scholars.findFirst({
      where: eq(scholars.slug, decodedSlug),
    }),
  ]);

  if (!scholar) notFound();

  const [authoredBooksRaw, teachingRows] = await Promise.all([
    db.query.books.findMany({
      where: and(
        eq(books.authorScholarId, scholar.id),
        eq(books.isPublished, true)
      ),
      with: {
        science: true,
        volumes: true,
        supplements: true,
      },
      orderBy: [asc(books.id)],
    }),
    db
      .select({
        teacherRowId: bookTeachers.id,
        bookId: bookTeachers.bookId,
        courseTitle: bookTeachers.title,
        playlistUrl: bookTeachers.playlistUrl,
        bookSlug: books.slug,
        bookTitle: books.title,
      })
      .from(bookTeachers)
      .innerJoin(books, eq(books.id, bookTeachers.bookId))
      .where(
        and(eq(bookTeachers.scholarId, scholar.id), eq(books.isPublished, true))
      )
      .orderBy(asc(bookTeachers.sortOrder), asc(bookTeachers.id)),
  ]);

  // Topic counts for authored books (for "وضع دراسة" badge on BookCard)
  const authoredBookIds = authoredBooksRaw.map((b) => b.id);
  const authoredTopicsRows =
    authoredBookIds.length > 0
      ? await db
          .select({ bookId: studyTopics.bookId })
          .from(studyTopics)
          .where(and(inArray(studyTopics.bookId, authoredBookIds), topicHasStudyText))
      : [];
  const topicsCountMap = new Map<number, number>();
  for (const r of authoredTopicsRows) {
    topicsCountMap.set(r.bookId, (topicsCountMap.get(r.bookId) ?? 0) + 1);
  }

  const authoredCards: BookCardData[] = authoredBooksRaw.map((raw) => {
    const loc = localizeBook(raw, locale);
    const sc = raw.science ? localizeScience(raw.science, locale) : null;
    return {
      id: raw.id,
      slug: raw.slug,
      title: loc.title,
      author: loc.author,
      description: loc.description,
      coverPath: loc.coverPath,
      science: sc ? { name: sc.name, slug: sc.slug } : null,
      volumes: raw.volumes.map((v) => ({ id: v.id, pdfPath: v.pdfPath })),
      supplements: raw.supplements.map((s) => ({ id: s.id })),
      studyTopicsCount: topicsCountMap.get(raw.id) ?? 0,
    };
  });

  // Load videos & uploaded audios for this scholar's teaching assignments
  const teacherRowIds = teachingRows.map((tr) => tr.teacherRowId);
  const [videosRaw, audiosRaw] =
    teacherRowIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(lessonVideos)
            .where(inArray(lessonVideos.teacherId, teacherRowIds))
            .orderBy(
              asc(lessonVideos.sortOrder),
              asc(lessonVideos.startSeconds),
              asc(lessonVideos.id)
            ),
          db
            .select()
            .from(lessonAudios)
            .where(inArray(lessonAudios.teacherId, teacherRowIds))
            .orderBy(
              asc(lessonAudios.sortOrder),
              asc(lessonAudios.startSeconds),
              asc(lessonAudios.id)
            ),
        ])
      : [[], []];

  const linkedTopicIds = [
    ...new Set(
      [...videosRaw.map((v) => v.topicId), ...audiosRaw.map((a) => a.topicId)]
        .filter((id): id is number => id !== null)
    ),
  ];
  const linkedTopicsRows =
    linkedTopicIds.length > 0
      ? await db
          .select({ id: studyTopics.id, title: studyTopics.title })
          .from(studyTopics)
          .where(inArray(studyTopics.id, linkedTopicIds))
      : [];
  const topicTitleMap = new Map(linkedTopicsRows.map((tp) => [tp.id, tp.title]));

  const coursesView: ScholarTaughtCourseView[] = teachingRows.map((tr) => ({
    teacherRowId: tr.teacherRowId,
    bookId: tr.bookId,
    bookSlug: tr.bookSlug,
    bookTitle: tr.bookTitle,
    courseTitle: tr.courseTitle,
    playlistUrl: tr.playlistUrl,
    videos: videosRaw
      .filter((v) => v.teacherId === tr.teacherRowId)
      .map((v) => ({
        id: v.id,
        bookId: v.bookId,
        teacherId: v.teacherId,
        chapterId: v.chapterId,
        topicId: v.topicId,
        title: v.title,
        sourceType: (v.sourceType === "direct"
          ? "direct"
          : "youtube") as VideoSourceType,
        videoUrl: v.videoUrl,
        youtubeId: v.youtubeId,
        downloadFilePath: v.downloadFilePath,
        downloadFileSizeBytes: v.downloadFileSizeBytes,
        startSeconds: v.startSeconds,
        endSeconds: v.endSeconds,
        durationSeconds: v.durationSeconds,
        notes: v.notes,
        sortOrder: v.sortOrder,
        topicTitle: v.topicId ? topicTitleMap.get(v.topicId) ?? null : null,
      })),
    audios: audiosRaw
      .filter((a) => a.teacherId === tr.teacherRowId)
      .map((a) => ({
        id: a.id,
        bookId: a.bookId,
        teacherId: a.teacherId,
        chapterId: a.chapterId,
        topicId: a.topicId,
        title: a.title,
        filePath: a.filePath,
        fileSizeBytes: a.fileSizeBytes,
        mimeType: a.mimeType,
        startSeconds: a.startSeconds,
        endSeconds: a.endSeconds,
        durationSeconds: a.durationSeconds,
        notes: a.notes,
        sortOrder: a.sortOrder,
        topicTitle: a.topicId ? topicTitleMap.get(a.topicId) ?? null : null,
      })),
  }));

  const role = normalizeScholarRole(scholar.role);
  const avatarUrl = getFileUrl(scholar.avatarPath);
  const initials = scholar.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-[var(--gold-dark)]"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>الرئيسية</span>
        </Link>
        <span>/</span>
        <Link href="/scholars" className="hover:text-[var(--gold-dark)]">
          المؤلفون والأساتذة
        </Link>
        <span>/</span>
        <span className="text-[var(--text-main)] font-semibold">
          {scholar.name}
        </span>
      </div>

      {/* Scholar Profile Hero Card */}
      <section className="riwaq-card p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row items-start gap-5">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={scholar.name}
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover border border-[var(--border-soft)] shadow-sm shrink-0"
            />
          ) : (
            <div
              className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl flex items-center justify-center shrink-0 shadow-sm border border-white/10"
              style={{
                background:
                  role === "teacher"
                    ? "linear-gradient(145deg, #B5924C 0%, #8E6E2F 100%)"
                    : "linear-gradient(145deg, var(--navy) 0%, #173A6C 100%)",
              }}
            >
              <span className="font-classical text-3xl text-[#F0D9A3] font-bold">
                {initials}
              </span>
            </div>
          )}

          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  role === "teacher"
                    ? "bg-[var(--navy)] text-[#F0D9A3]"
                    : role === "both"
                    ? "bg-[var(--gold)] text-white"
                    : "bg-[var(--gold-soft)] text-[var(--gold-dark)]"
                }`}
              >
                {SCHOLAR_ROLE_LABELS[role]}
              </span>
              {scholar.hawza && (
                <span className="px-3 py-1 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)] inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>{scholar.hawza}</span>
                </span>
              )}
              {scholar.era && (
                <span className="px-3 py-1 rounded-full text-xs riwaq-pill-soft text-[var(--text-muted)] inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>{scholar.era}</span>
                </span>
              )}
            </div>

            <div>
              <h1 className="text-xl sm:text-3xl font-bold text-[var(--text-main)] leading-snug">
                {scholar.name}
              </h1>
              {scholar.title && (
                <p className="text-sm text-[var(--gold-dark)] font-medium mt-1">
                  {scholar.title}
                </p>
              )}
            </div>

            {scholar.bio && (
              <p className="text-sm text-[var(--text-muted)] leading-relaxed max-w-3xl">
                {scholar.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {authoredCards.length > 0 && (
                <span className="px-3.5 py-1.5 rounded-xl text-xs font-semibold riwaq-pill text-[var(--text-main)] inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>{authoredCards.length} كتاب مؤلَّف في المنصة</span>
                </span>
              )}
              {coursesView.length > 0 && (
                <span className="px-3.5 py-1.5 rounded-xl text-xs font-semibold riwaq-pill text-[var(--text-main)] inline-flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>
                    يُدرّس {coursesView.length} كتاب
                    {videosRaw.length > 0 || audiosRaw.length > 0
                      ? ` (${[
                          videosRaw.length > 0
                            ? `${videosRaw.length} مرئي`
                            : null,
                          audiosRaw.length > 0
                            ? `${audiosRaw.length} صوتي`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" • ")})`
                      : ""}
                  </span>
                </span>
              )}
              {scholar.youtubeUrl && (
                <a
                  href={scholar.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95"
                  style={{ backgroundColor: "var(--navy)" }}
                >
                  <Video className="w-3.5 h-3.5 text-[#F0D9A3]" />
                  <span>قناة اليوتيوب</span>
                  <ExternalLink className="w-3 h-3 opacity-80" />
                </a>
              )}
              {scholar.websiteUrl && (
                <a
                  href={scholar.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--text-main)] inline-flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-[var(--gold)]" />
                  <span>الموقع / القناة</span>
                  <ExternalLink className="w-3 h-3 opacity-70" />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Authored Books Section */}
      {authoredCards.length > 0 && (
        <section className="riwaq-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border-soft)]">
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[var(--gold)]" />
              <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                مؤلفات {scholar.name} في رِواق ({authoredCards.length})
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {authoredCards.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        </section>
      )}

      {/* Taught Books & Embedded Video Lectures Section */}
      <ScholarLecturesSection scholarName={scholar.name} courses={coursesView} />

      {/* Empty Fallback if neither books nor courses yet */}
      {authoredCards.length === 0 && coursesView.length === 0 && (
        <div className="riwaq-card p-8 text-center text-xs text-[var(--text-muted)]">
          لم تُربط كتب أو دروس مرئية بهذا الملف بعد؛ يمكن ربطها من لوحة التحكم.
        </div>
      )}
    </div>
  );
}
