import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { ArrowRight, BookOpen, GraduationCap, Users } from "lucide-react";
import { db } from "@/db";
import {
  books,
  bookTeachers,
  lessonAudios,
  lessonVideos,
  scholars,
} from "@/db/schema";
import {
  normalizeScholarRole,
  type ScholarCardView,
} from "@/lib/scholars";
import { ScholarsExplorer } from "@/components/scholars-explorer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "المؤلفون والأساتذة",
  description:
    "دليل أعلام ومؤلفي المتون الحوزوية وأساتذة التدريس المرئي في منصة رِواق، مع مؤلفاتهم ودروسهم المصوّرة.",
};

export default async function ScholarsPage() {
  const [allScholars, publishedBooks, allBookTeachers, allVideos, allAudios] =
    await Promise.all([
      db
        .select()
        .from(scholars)
        .orderBy(asc(scholars.sortOrder), asc(scholars.id)),
      db
        .select({
          id: books.id,
          authorScholarId: books.authorScholarId,
        })
        .from(books)
        .where(eq(books.isPublished, true)),
      db
        .select({
          id: bookTeachers.id,
          bookId: bookTeachers.bookId,
          scholarId: bookTeachers.scholarId,
        })
        .from(bookTeachers),
      db
        .select({
          id: lessonVideos.id,
          teacherId: lessonVideos.teacherId,
        })
        .from(lessonVideos),
      db
        .select({
          id: lessonAudios.id,
          teacherId: lessonAudios.teacherId,
        })
        .from(lessonAudios),
    ]);

  const authoredCountByScholar = new Map<number, number>();
  for (const b of publishedBooks) {
    if (b.authorScholarId !== null) {
      authoredCountByScholar.set(
        b.authorScholarId,
        (authoredCountByScholar.get(b.authorScholarId) ?? 0) + 1
      );
    }
  }

  const videosCountByTeacherRow = new Map<number, number>();
  for (const v of allVideos) {
    videosCountByTeacherRow.set(
      v.teacherId,
      (videosCountByTeacherRow.get(v.teacherId) ?? 0) + 1
    );
  }

  const audiosCountByTeacherRow = new Map<number, number>();
  for (const a of allAudios) {
    audiosCountByTeacherRow.set(
      a.teacherId,
      (audiosCountByTeacherRow.get(a.teacherId) ?? 0) + 1
    );
  }

  const taughtBooksByScholar = new Map<number, Set<number>>();
  const videosCountByScholar = new Map<number, number>();
  const audiosCountByScholar = new Map<number, number>();
  for (const bt of allBookTeachers) {
    if (bt.scholarId === null) continue;
    if (!taughtBooksByScholar.has(bt.scholarId)) {
      taughtBooksByScholar.set(bt.scholarId, new Set());
    }
    taughtBooksByScholar.get(bt.scholarId)!.add(bt.bookId);
    videosCountByScholar.set(
      bt.scholarId,
      (videosCountByScholar.get(bt.scholarId) ?? 0) +
        (videosCountByTeacherRow.get(bt.id) ?? 0)
    );
    audiosCountByScholar.set(
      bt.scholarId,
      (audiosCountByScholar.get(bt.scholarId) ?? 0) +
        (audiosCountByTeacherRow.get(bt.id) ?? 0)
    );
  }

  const cards: ScholarCardView[] = allScholars.map((sc) => ({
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
    authoredBooksCount: authoredCountByScholar.get(sc.id) ?? 0,
    taughtBooksCount: taughtBooksByScholar.get(sc.id)?.size ?? 0,
    videosCount: videosCountByScholar.get(sc.id) ?? 0,
    audiosCount: audiosCountByScholar.get(sc.id) ?? 0,
  }));

  const authorsTotal = cards.filter(
    (c) => c.role === "author" || c.role === "both" || c.authoredBooksCount > 0
  ).length;
  const teachersTotal = cards.filter(
    (c) => c.role === "teacher" || c.role === "both" || c.taughtBooksCount > 0
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Link
          href="/"
          className="inline-flex items-center gap-1 hover:text-[var(--gold-dark)]"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>الرئيسية</span>
        </Link>
        <span>/</span>
        <span className="text-[var(--text-main)] font-semibold">
          المؤلفون والأساتذة
        </span>
      </div>

      {/* Royal Navy Hero Banner */}
      <section
        className="rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, var(--navy) 0%, #153564 60%, #1C447A 100%)",
        }}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/12 text-[#F0D9A3]">
              <Users className="w-3.5 h-3.5" />
              <span>دليل الأعلام والمدرّسين في رِواق</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold leading-snug">
              المؤلفون والأساتذة
            </h1>
            <p className="text-xs sm:text-sm text-[#C8D6E8] leading-relaxed">
              تعرّف على مؤلفي المتون الحوزوية المعتمدة وأساتذة التدريس المرئي، واستعرض كتب كل عالِم وشروحه المصوّرة في مكان واحد.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 shrink-0">
            <div className="rounded-2xl bg-white/10 backdrop-blur-xs px-4 py-3 text-center border border-white/10">
              <div className="text-xl sm:text-2xl font-bold text-[#F0D9A3]">
                {cards.length}
              </div>
              <div className="text-[11px] text-[#C8D6E8] mt-0.5">إجمالي الأعلام</div>
            </div>
            <div className="rounded-2xl bg-white/10 backdrop-blur-xs px-4 py-3 text-center border border-white/10">
              <div className="text-xl sm:text-2xl font-bold text-white flex items-center justify-center gap-1">
                <BookOpen className="w-4 h-4 text-[#F0D9A3]" />
                <span>{authorsTotal}</span>
              </div>
              <div className="text-[11px] text-[#C8D6E8] mt-0.5">مؤلفاً</div>
            </div>
            <div className="rounded-2xl bg-white/10 backdrop-blur-xs px-4 py-3 text-center border border-white/10">
              <div className="text-xl sm:text-2xl font-bold text-white flex items-center justify-center gap-1">
                <GraduationCap className="w-4 h-4 text-[#F0D9A3]" />
                <span>{teachersTotal}</span>
              </div>
              <div className="text-[11px] text-[#C8D6E8] mt-0.5">أستاذاً مدرّساً</div>
            </div>
          </div>
        </div>
      </section>

      <ScholarsExplorer scholars={cards} />
    </div>
  );
}
