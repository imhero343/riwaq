"use client";

import { useState } from "react";
import { Headphones, Video } from "lucide-react";
import type { BookTeacherView, LessonVideoView } from "@/lib/video";
import type { LessonAudioView } from "@/lib/audio";
import {
  BookVideosManager,
  type AdminChapterOption,
  type AdminScholarOption,
  type AdminTopicOption,
} from "@/components/admin/book-videos-manager";
import { BookAudiosManager } from "@/components/admin/book-audios-manager";

export function BookMediaTabs({
  bookId,
  bookTitle,
  chapters,
  topics,
  scholarsDirectory,
  initialTeachers,
  initialVideos,
  initialAudios,
}: {
  bookId: number;
  bookTitle: string;
  chapters: AdminChapterOption[];
  topics: AdminTopicOption[];
  scholarsDirectory: AdminScholarOption[];
  initialTeachers: BookTeacherView[];
  initialVideos: LessonVideoView[];
  initialAudios: LessonAudioView[];
}) {
  const [activeMediaTab, setActiveMediaTab] = useState<"videos" | "audios">(
    "videos"
  );
  const [sharedTeachers, setSharedTeachers] =
    useState<BookTeacherView[]>(initialTeachers);

  function handleTeacherLinkedFromAudio(teacher: BookTeacherView) {
    setSharedTeachers((prev) =>
      prev.some((t) => t.id === teacher.id) ? prev : [...prev, teacher]
    );
  }

  return (
    <section className="riwaq-card p-5 sm:p-6 space-y-5">
      {/* Unified Media Type Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-soft)]">
        <div className="inline-flex flex-wrap rounded-2xl p-1 riwaq-pill-soft gap-1">
          <button
            type="button"
            onClick={() => setActiveMediaTab("videos")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
              activeMediaTab === "videos"
                ? "bg-[var(--gold)] text-white shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <Video className="w-4 h-4" />
            <span>الدروس المرئية (فيديو)</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/15 dark:bg-white/15">
              {initialVideos.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMediaTab("audios")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition ${
              activeMediaTab === "audios"
                ? "bg-[var(--gold)] text-white shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
            }`}
          >
            <Headphones className="w-4 h-4" />
            <span>الدروس الصوتية (رفع ملف صوتي)</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/15 dark:bg-white/15">
              {initialAudios.length}
            </span>
          </button>
        </div>

        <span className="text-[11px] text-[var(--text-muted)]">
          الأساتذة مشتركون تلقائياً بين الدروس المرئية والصوتية ({sharedTeachers.length} أستاذ)
        </span>
      </div>

      {/* Keep both panels mounted (hidden via CSS) so switching tabs preserves state! */}
      <div className={activeMediaTab === "videos" ? "block" : "hidden"}>
        <BookVideosManager
          bookId={bookId}
          bookTitle={bookTitle}
          chapters={chapters}
          topics={topics}
          scholarsDirectory={scholarsDirectory}
          initialTeachers={sharedTeachers}
          initialVideos={initialVideos}
          embedded
          onTeachersChange={setSharedTeachers}
        />
      </div>

      <div className={activeMediaTab === "audios" ? "block" : "hidden"}>
        <BookAudiosManager
          bookId={bookId}
          bookTitle={bookTitle}
          chapters={chapters}
          topics={topics}
          scholarsDirectory={scholarsDirectory}
          teachers={sharedTeachers}
          onTeacherLinked={handleTeacherLinkedFromAudio}
          initialAudios={initialAudios}
        />
      </div>
    </section>
  );
}
