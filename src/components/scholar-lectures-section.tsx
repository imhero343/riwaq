"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  ExternalLink,
  Headphones,
  PlayCircle,
  Video,
} from "lucide-react";
import { formatSeconds, type LessonVideoView } from "@/lib/video";
import type { LessonAudioView } from "@/lib/audio";
import { RiwaqVideoPlayer } from "./riwaq-video-player";
import { RiwaqAudioPlayer } from "./riwaq-audio-player";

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
  audios: Array<
    LessonAudioView & {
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
  const firstCourse = courses[0];
  const [mediaMode, setMediaMode] = useState<"videos" | "audios">(
    firstCourse && firstCourse.videos.length === 0 && firstCourse.audios.length > 0
      ? "audios"
      : "videos"
  );
  const [activeVideoId, setActiveVideoId] = useState<number | null>(
    firstCourse?.videos[0]?.id ?? null
  );
  const [activeAudioId, setActiveAudioId] = useState<number | null>(
    firstCourse?.audios[0]?.id ?? null
  );

  if (courses.length === 0) return null;

  const currentCourse = courses[selectedCourseIdx] ?? courses[0]!;
  const hasVideos = currentCourse.videos.length > 0;
  const hasAudios = currentCourse.audios.length > 0;
  const effectiveMode: "videos" | "audios" =
    mediaMode === "audios" && hasAudios
      ? "audios"
      : hasVideos
      ? "videos"
      : hasAudios
      ? "audios"
      : "videos";

  const currentVideo =
    currentCourse.videos.find((v) => v.id === activeVideoId) ??
    currentCourse.videos[0] ??
    null;
  const currentAudio =
    currentCourse.audios.find((a) => a.id === activeAudioId) ??
    currentCourse.audios[0] ??
    null;

  return (
    <section className="riwaq-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-soft)]">
        <div className="flex items-center gap-2">
          <Video className="w-5 h-5 text-[var(--gold)]" />
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
            الكتب والدروس المرئية والصوتية التي يُدرّسها ({courses.length})
          </h2>
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          تُشغَّل مباشرة بمشغّلات رِواق المخصصة
        </span>
      </div>

      {/* Course / Book Switcher */}
      <div className="flex flex-wrap gap-2">
        {courses.map((c, idx) => {
          const active = idx === selectedCourseIdx;
          const totalItems = c.videos.length + c.audios.length;
          return (
            <button
              key={c.teacherRowId}
              type="button"
              onClick={() => {
                setSelectedCourseIdx(idx);
                setActiveVideoId(c.videos[0]?.id ?? null);
                setActiveAudioId(c.audios[0]?.id ?? null);
                if (c.videos.length === 0 && c.audios.length > 0) {
                  setMediaMode("audios");
                } else if (c.videos.length > 0) {
                  setMediaMode("videos");
                }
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
                {totalItems} درس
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
          {hasVideos && hasAudios && (
            <div className="inline-flex rounded-xl p-0.5 riwaq-pill gap-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setMediaMode("videos")}
                className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition ${
                  effectiveMode === "videos"
                    ? "bg-[var(--gold)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <Video className="w-3 h-3" />
                <span>فيديو ({currentCourse.videos.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaMode("audios")}
                className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition ${
                  effectiveMode === "audios"
                    ? "bg-[var(--gold)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <Headphones className="w-3 h-3" />
                <span>صوت ({currentCourse.audios.length})</span>
              </button>
            </div>
          )}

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

      {effectiveMode === "videos" && currentVideo ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            <RiwaqVideoPlayer
              video={currentVideo}
              teacherName={scholarName}
              teacherTitle={currentCourse.courseTitle}
              bookTitle={currentCourse.bookTitle}
              bookSlug={currentCourse.bookSlug}
              topicTitle={currentVideo.topicTitle}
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
      ) : effectiveMode === "audios" && currentAudio ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-8">
            <RiwaqAudioPlayer
              audio={currentAudio}
              teacherName={scholarName}
              teacherTitle={currentCourse.courseTitle}
              bookTitle={currentCourse.bookTitle}
              bookSlug={currentCourse.bookSlug}
              topicTitle={currentAudio.topicTitle}
              siblingSegments={currentCourse.audios
                .filter((a) => a.filePath === currentAudio.filePath)
                .sort((a, b) => a.startSeconds - b.startSeconds)
                .map((a) => ({
                  audioId: a.id,
                  topicId: a.topicId,
                  title: a.title,
                  topicTitle: a.topicTitle,
                  startSeconds: a.startSeconds,
                  endSeconds: a.endSeconds,
                }))}
              onSelectSegment={(seg) => setActiveAudioId(seg.audioId)}
            />
          </div>

          <div className="lg:col-span-4 space-y-1.5 max-h-[420px] overflow-y-auto pe-1">
            {currentCourse.audios.map((a, i) => {
              const isPlaying = a.id === currentAudio.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setActiveAudioId(a.id)}
                  className={`w-full text-start rounded-2xl px-3 py-2.5 text-xs transition cursor-pointer border space-y-1 ${
                    isPlaying
                      ? "bg-[var(--gold)] text-white border-[var(--gold)] font-semibold"
                      : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Headphones className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {i + 1}. {a.title}
                      </span>
                    </span>
                    {(a.startSeconds > 0 || a.endSeconds !== null) && (
                      <span
                        dir="ltr"
                        className="text-[10px] font-mono opacity-85 shrink-0 inline-flex items-center gap-0.5"
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {formatSeconds(a.startSeconds)}
                      </span>
                    )}
                  </div>
                  {a.topicTitle && (
                    <div className="text-[10px] opacity-80 truncate ps-5">
                      {a.topicTitle}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="riwaq-pill-soft rounded-2xl p-5 text-center text-xs text-[var(--text-muted)]">
          لم تُضف دروس مرئية أو صوتية لهذا الكتاب بعد.
        </div>
      )}
    </section>
  );
}
