"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  ExternalLink,
  PlayCircle,
  Video,
} from "lucide-react";
import { formatSeconds, type LessonVideoView } from "@/lib/video";
import { RiwaqVideoPlayer } from "./riwaq-video-player";

export interface ScholarTaughtCourseView {
  teacherRowId: number;
  bookId: number;
  bookSlug: string;
  bookTitle: string;
  courseTitle: string | null;
  playlistUrl: string | null;
  videos: Array<
    LessonVideoView & {
      topicTitle: string | null;
    }
  >;
}

export function ScholarLecturesSection({
  scholarName,
  courses,
}: {
  scholarName: string;
  courses: ScholarTaughtCourseView[];
}) {
  const [selectedCourseIdx, setSelectedCourseIdx] = useState(0);
  const [activeVideoId, setActiveVideoId] = useState<number | null>(
    courses[0]?.videos[0]?.id ?? null
  );

  if (courses.length === 0) return null;

  const currentCourse = courses[selectedCourseIdx] ?? courses[0]!;
  const currentVideo =
    currentCourse.videos.find((v) => v.id === activeVideoId) ??
    currentCourse.videos[0] ??
    null;

  return (
    <section className="riwaq-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-soft)]">
        <div className="flex items-center gap-2">
          <Video className="w-5 h-5 text-[var(--gold)]" />
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
            الكتب والدروس المرئية التي يُدرّسها ({courses.length})
          </h2>
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          تُشغَّل مباشرة بمشغّل رِواق المخصص
        </span>
      </div>

      {/* Course / Book Switcher */}
      <div className="flex flex-wrap gap-2">
        {courses.map((c, idx) => {
          const active = idx === selectedCourseIdx;
          return (
            <button
              key={c.teacherRowId}
              type="button"
              onClick={() => {
                setSelectedCourseIdx(idx);
                setActiveVideoId(c.videos[0]?.id ?? null);
              }}
              className={`px-4 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 border ${
                active
                  ? "bg-[var(--navy)] text-white border-[var(--navy)] shadow-xs"
                  : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
              }`}
            >
              <BookOpen
                className={`w-3.5 h-3.5 ${
                  active ? "text-[#E3C582]" : "text-[var(--gold)]"
                }`}
              />
              <span>{c.bookTitle}</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/15 dark:bg-white/15">
                {c.videos.length} درس
              </span>
            </button>
          );
        })}
      </div>

      {/* Selected Course Header */}
      <div className="riwaq-pill-soft rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-sm font-bold text-[var(--text-main)]">
            شرح كتاب: {currentCourse.bookTitle}
          </div>
          {currentCourse.courseTitle && (
            <div className="text-xs text-[var(--text-muted)]">
              {currentCourse.courseTitle}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/books/${currentCourse.bookSlug}`}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>صفحة الكتاب والدراسة</span>
          </Link>
          {currentCourse.playlistUrl && (
            <a
              href={currentCourse.playlistUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)] inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[var(--gold)]" />
              <span>قائمة التشغيل</span>
            </a>
          )}
        </div>
      </div>

      {currentVideo ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            <RiwaqVideoPlayer
              video={currentVideo}
              teacherName={scholarName}
              teacherTitle={currentCourse.courseTitle}
            />
          </div>

          <div className="lg:col-span-4 space-y-1.5 max-h-[420px] overflow-y-auto pe-1">
            {currentCourse.videos.map((v, i) => {
              const isPlaying = v.id === currentVideo.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setActiveVideoId(v.id)}
                  className={`w-full text-start rounded-2xl px-3 py-2.5 text-xs transition cursor-pointer border space-y-1 ${
                    isPlaying
                      ? "bg-[var(--gold)] text-white border-[var(--gold)] font-semibold"
                      : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {i + 1}. {v.title}
                      </span>
                    </span>
                    {(v.startSeconds > 0 || v.endSeconds !== null) && (
                      <span
                        dir="ltr"
                        className="text-[10px] font-mono opacity-85 shrink-0 inline-flex items-center gap-0.5"
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {formatSeconds(v.startSeconds)}
                      </span>
                    )}
                  </div>
                  {v.topicTitle && (
                    <div className="text-[10px] opacity-80 truncate ps-5">
                      {v.topicTitle}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="riwaq-pill-soft rounded-2xl p-5 text-center text-xs text-[var(--text-muted)]">
          لم تُضف مقاطع فيديو لهذا الكتاب بعد.
        </div>
      )}
    </section>
  );
}
