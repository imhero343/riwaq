"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  CloudDownload,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Headphones,
  Layers,
  Maximize2,
  PenLine,
  PlayCircle,
  Send,
  Sparkles,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import {
  formatBytesLocalized,
  getSupplementLabelLocalized,
  type Locale,
} from "@/lib/i18n";
import { getDownloadHref, getFileUrl } from "@/lib/files";
import {
  formatSeconds,
  type BookTeacherView,
  type LessonVideoView,
} from "@/lib/video";
import type { LessonAudioView, SiblingAudioSegmentItem } from "@/lib/audio";
import {
  StudyModePanel,
  type StudyChapterView,
} from "@/components/study-mode-panel";
import {
  RiwaqVideoPlayer,
  type SiblingSegmentItem,
} from "@/components/riwaq-video-player";
import { RiwaqAudioPlayer } from "@/components/riwaq-audio-player";
import type { StudyQuizQuestion } from "@/components/quiz-runner";
import { useI18n } from "./i18n-provider";
import { READER_MESSAGES } from "@/lib/reader-i18n";

interface VolumeItem {
  id: number;
  volumeNumber: number;
  title: string;
  pdfPath: string | null;
  pdfSizeBytes: number | null;
  pageCount: number | null;
  telegramUrl: string | null;
}

interface SupplementItem {
  id: number;
  title: string;
  type: string;
  description: string | null;
  filePath: string | null;
  fileSizeBytes: number | null;
  mimeType: string | null;
  telegramUrl: string | null;
}

export function BookStudyWorkspace({
  bookId,
  bookSlug = null,
  teacherLayers = [],
  bookTitle,
  bookTelegramUrl,
  studyOverview,
  volumes,
  supplements,
  studyChapters,
  bookExamQuestions,
  studyLanguage = "ar",
  teachers = [],
  lessonVideos = [],
  lessonAudios = [],
}: {
  bookId: number;
  bookSlug?: string | null;
  /** Teachers' annotation links published for this book. */
  teacherLayers?: Array<{ token: string; ownerName: string; title: string | null; pageFrom: number | null; pageTo: number | null }>;
  bookTitle: string;
  bookTelegramUrl: string | null;
  studyOverview: string | null;
  volumes: VolumeItem[];
  supplements: SupplementItem[];
  studyChapters: StudyChapterView[];
  bookExamQuestions: StudyQuizQuestion[];
  studyLanguage?: Locale;
  teachers?: BookTeacherView[];
  lessonVideos?: LessonVideoView[];
  lessonAudios?: LessonAudioView[];
}) {
  const { locale, t } = useI18n();
  const rt = READER_MESSAGES[locale];
  // A course written for the site has no printed book: no files, and no page numbers in its lessons.
  const hasBook =
    volumes.length > 0 ||
    supplements.length > 0 ||
    studyChapters.length === 0 ||
    studyChapters.some((c) => c.pageStart || c.topics.some((tp) => tp.pageStart));
  const sortedVolumes = [...volumes].sort(
    (a, b) => a.volumeNumber - b.volumeNumber
  );
  const firstWithPdf = sortedVolumes.findIndex((v) => Boolean(v.pdfPath));
  const hasStudyContent = studyChapters.length > 0;
  const hasVideos = lessonVideos.length > 0;
  const hasAudios = lessonAudios.length > 0;

  const [activeTab, setActiveTab] = useState<
    "study" | "videos" | "audios" | "pdf"
  >(hasStudyContent ? "study" : hasVideos ? "videos" : hasAudios ? "audios" : "pdf");
  const [selectedVolIdx, setSelectedVolIdx] = useState(
    firstWithPdf >= 0 ? firstWithPdf : 0
  );
  const [pdfPageAnchor, setPdfPageAnchor] = useState<number | null>(null);
  const [showMobileInlinePdf, setShowMobileInlinePdf] = useState(false);
  const [previewSupplement, setPreviewSupplement] =
    useState<SupplementItem | null>(null);
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [savingOffline, setSavingOffline] = useState(false);

  // Videos Tab + Shared Preferred Teacher State
  const [preferredTeacherId, setPreferredTeacherId] = useState<number | null>(
    teachers[0]?.id ?? null
  );
  const [selectedVideoId, setSelectedVideoId] = useState<number | null>(
    lessonVideos[0]?.id ?? null
  );
  const [selectedAudioId, setSelectedAudioId] = useState<number | null>(
    lessonAudios[0]?.id ?? null
  );
  const [jumpToStudyTopicId, setJumpToStudyTopicId] = useState<number | null>(
    null
  );

  const chapterMap = useMemo(
    () => new Map(studyChapters.map((c) => [c.id, c])),
    [studyChapters]
  );
  const topicMap = useMemo(
    () =>
      new Map(
        studyChapters.flatMap((c) => c.topics.map((tp) => [tp.id, tp] as const))
      ),
    [studyChapters]
  );
  const teacherMap = useMemo(
    () => new Map(teachers.map((tr) => [tr.id, tr])),
    [teachers]
  );

  const activeVideosTabTeacher = useMemo(() => {
    if (teachers.length === 0) return null;
    if (preferredTeacherId !== null) {
      const found = teachers.find((tr) => tr.id === preferredTeacherId);
      if (found) return found;
    }
    return teachers[0] ?? null;
  }, [teachers, preferredTeacherId]);

  const teacherVideos = useMemo(() => {
    if (!activeVideosTabTeacher) return lessonVideos;
    return lessonVideos.filter((v) => v.teacherId === activeVideosTabTeacher.id);
  }, [lessonVideos, activeVideosTabTeacher]);

  const activeTabVideo = useMemo(() => {
    if (teacherVideos.length === 0) return lessonVideos[0] ?? null;
    if (selectedVideoId !== null) {
      const found = teacherVideos.find((v) => v.id === selectedVideoId);
      if (found) return found;
    }
    return teacherVideos[0] ?? null;
  }, [teacherVideos, lessonVideos, selectedVideoId]);

  // Alternate teachers explaining the exact same topic as activeTabVideo
  const sameTopicAlternateTeachers = useMemo(() => {
    if (!activeTabVideo?.topicId) return [];
    const seen = new Set<number>();
    const list: Array<{ teacher: BookTeacherView; video: LessonVideoView }> = [];
    for (const v of lessonVideos) {
      if (v.topicId === activeTabVideo.topicId && !seen.has(v.teacherId)) {
        seen.add(v.teacherId);
        const tr = teacherMap.get(v.teacherId);
        if (tr) list.push({ teacher: tr, video: v });
      }
    }
    return list;
  }, [activeTabVideo, lessonVideos, teacherMap]);

  const tabSiblingSegments: SiblingSegmentItem[] = useMemo(() => {
    if (!activeTabVideo) return [];
    return lessonVideos
      .filter(
        (v) =>
          v.teacherId === activeTabVideo.teacherId &&
          (activeTabVideo.youtubeId
            ? v.youtubeId === activeTabVideo.youtubeId
            : v.videoUrl === activeTabVideo.videoUrl)
      )
      .sort((a, b) => a.startSeconds - b.startSeconds || a.sortOrder - b.sortOrder)
      .map((v) => ({
        videoId: v.id,
        topicId: v.topicId,
        title: v.title,
        topicTitle: v.topicId ? topicMap.get(v.topicId)?.title ?? null : null,
        startSeconds: v.startSeconds,
        endSeconds: v.endSeconds,
      }));
  }, [activeTabVideo, lessonVideos, topicMap]);

  // Audios Tab Computations
  const audioTeachersList = useMemo(() => {
    const ids = new Set(lessonAudios.map((a) => a.teacherId));
    return teachers.filter((tr) => ids.has(tr.id));
  }, [teachers, lessonAudios]);

  const activeAudiosTabTeacher = useMemo(() => {
    if (audioTeachersList.length === 0) return null;
    if (preferredTeacherId !== null) {
      const found = audioTeachersList.find((tr) => tr.id === preferredTeacherId);
      if (found) return found;
    }
    return audioTeachersList[0] ?? null;
  }, [audioTeachersList, preferredTeacherId]);

  const teacherAudios = useMemo(() => {
    if (!activeAudiosTabTeacher) return lessonAudios;
    return lessonAudios.filter((a) => a.teacherId === activeAudiosTabTeacher.id);
  }, [lessonAudios, activeAudiosTabTeacher]);

  const activeTabAudio = useMemo(() => {
    if (teacherAudios.length === 0) return lessonAudios[0] ?? null;
    if (selectedAudioId !== null) {
      const found = teacherAudios.find((a) => a.id === selectedAudioId);
      if (found) return found;
    }
    return teacherAudios[0] ?? null;
  }, [teacherAudios, lessonAudios, selectedAudioId]);

  const sameTopicAlternateAudioTeachers = useMemo(() => {
    if (!activeTabAudio?.topicId) return [];
    const seen = new Set<number>();
    const list: Array<{ teacher: BookTeacherView; audio: LessonAudioView }> = [];
    for (const a of lessonAudios) {
      if (a.topicId === activeTabAudio.topicId && !seen.has(a.teacherId)) {
        seen.add(a.teacherId);
        const tr = teacherMap.get(a.teacherId);
        if (tr) list.push({ teacher: tr, audio: a });
      }
    }
    return list;
  }, [activeTabAudio, lessonAudios, teacherMap]);

  const tabSiblingAudioSegments: SiblingAudioSegmentItem[] = useMemo(() => {
    if (!activeTabAudio) return [];
    return lessonAudios
      .filter(
        (a) =>
          a.teacherId === activeTabAudio.teacherId &&
          a.filePath === activeTabAudio.filePath
      )
      .sort((a, b) => a.startSeconds - b.startSeconds || a.sortOrder - b.sortOrder)
      .map((a) => ({
        audioId: a.id,
        topicId: a.topicId,
        title: a.title,
        topicTitle: a.topicId ? topicMap.get(a.topicId)?.title ?? null : null,
        startSeconds: a.startSeconds,
        endSeconds: a.endSeconds,
      }));
  }, [activeTabAudio, lessonAudios, topicMap]);

  const activeVolume = sortedVolumes[selectedVolIdx] ?? null;
  const activePdfUrl = getFileUrl(activeVolume?.pdfPath);
  const activeTelegram = activeVolume?.telegramUrl || bookTelegramUrl;
  // The in-site reader (pen, highlighter, notes), opened at the current topic's page.
  const readerHref =
    bookSlug && activeVolume?.pdfPath
      ? `/books/${bookSlug}/read?v=${activeVolume.id}${pdfPageAnchor ? `&page=${pdfPageAnchor}` : ""}`
      : null;

  useEffect(() => {
    if (typeof window === "undefined" || !("caches" in window)) return;
    caches
      .open("riwaq-offline-books-v1")
      .then((cache) => cache.match(window.location.pathname))
      .then((hit) => setOfflineSaved(Boolean(hit)))
      .catch(() => {});
  }, []);

  async function toggleSaveOffline() {
    if (typeof window === "undefined" || !("caches" in window)) return;
    setSavingOffline(true);
    try {
      const cache = await caches.open("riwaq-offline-books-v1");
      const pagePath = window.location.pathname;
      const pdfUrls = sortedVolumes
        .map((v) => getFileUrl(v.pdfPath))
        .filter((u): u is string => typeof u === "string" && u.startsWith("/"));

      if (offlineSaved) {
        await cache.delete(pagePath);
        for (const u of pdfUrls) await cache.delete(u);
        setOfflineSaved(false);
      } else {
        await cache.add(pagePath);
        for (const u of pdfUrls) {
          try {
            await cache.add(u);
          } catch {
            // Skip external or unavailable PDFs cleanly
          }
        }
        setOfflineSaved(true);
      }
    } finally {
      setSavingOffline(false);
    }
  }

  function handleJumpToPdfPage(page: number, volumeNumber?: number | null) {
    if (volumeNumber) {
      const idx = sortedVolumes.findIndex((v) => v.volumeNumber === volumeNumber);
      if (idx >= 0) setSelectedVolIdx(idx);
    }
    setPdfPageAnchor(page);
    setActiveTab("pdf");
  }

  const totalTopicsCount = studyChapters.reduce(
    (sum, c) => sum + c.topics.length,
    0
  );

  const activePdfHref = activePdfUrl
    ? pdfPageAnchor
      ? `${activePdfUrl}#page=${pdfPageAnchor}`
      : activePdfUrl
    : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Main tabs: study / lectures (video + audio) / book PDF (+ supplements) */}
      <div className="flex items-center gap-0.5 sm:gap-1 border-b border-[var(--border-soft)] overflow-x-auto">
        {(
          [
            {
              key: "study",
              show: true,
              active: activeTab === "study",
              onClick: () => setActiveTab("study"),
              icon: GraduationCap,
              label: t.book.tabStudyShort,
            },
            {
              key: "lectures",
              show: hasVideos || hasAudios,
              active: activeTab === "videos" || activeTab === "audios",
              onClick: () => setActiveTab(hasVideos ? "videos" : "audios"),
              icon: hasVideos ? Video : Headphones,
              label: t.book.tabLectures,
            },
            {
              key: "pdf",
              show: hasBook,
              active: activeTab === "pdf",
              onClick: () => setActiveTab("pdf"),
              icon: FileText,
              label: t.book.tabPdfShort,
            },
          ] as const
        )
          .filter((tab) => tab.show)
          .map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={tab.onClick}
              aria-current={tab.active ? "page" : undefined}
              className={`shrink-0 px-2.5 sm:px-4 py-3 -mb-px border-b-2 text-[13px] sm:text-sm font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                tab.active
                  ? "border-[var(--gold)] text-[var(--text-main)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <tab.icon
                className={`w-4 h-4 shrink-0 ${tab.active ? "text-[var(--gold)]" : ""}`}
                aria-hidden
              />
              <span>{tab.label}</span>
            </button>
          ))}

        <button
          type="button"
          disabled={savingOffline}
          onClick={toggleSaveOffline}
          title={t.book.saveOfflineTitle}
          className={`ms-auto shrink-0 px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60 ${
            offlineSaved
              ? "text-emerald-700 dark:text-emerald-300"
              : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
          }`}
        >
          {offlineSaved ? (
            <CheckCircle2 className="w-4 h-4" aria-hidden />
          ) : (
            <CloudDownload className="w-4 h-4" aria-hidden />
          )}
          <span className="hidden sm:inline">
            {savingOffline
              ? t.book.savingOffline
              : offlineSaved
              ? t.book.savedOffline
              : t.book.saveOffline}
          </span>
        </button>
      </div>

      {/* Lectures: switch between video and audio when both exist */}
      {(activeTab === "videos" || activeTab === "audios") && hasVideos && hasAudios && (
        <div className="inline-flex p-1 rounded-xl riwaq-pill">
          {(
            [
              { key: "videos", label: "فيديو", icon: Video, count: lessonVideos.length },
              { key: "audios", label: "صوت", icon: Headphones, count: lessonAudios.length },
            ] as const
          ).map((k) => (
            <button
              key={k.key}
              type="button"
              onClick={() => setActiveTab(k.key)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === k.key
                  ? "bg-[var(--surface)] text-[var(--text-main)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <k.icon className="w-3.5 h-3.5" aria-hidden />
              <span>{k.label}</span>
              <span className="opacity-70">({k.count})</span>
            </button>
          ))}
        </div>
      )}

      {/* Tab 1: Interactive Study Mode */}
      {activeTab === "study" && (
        <StudyModePanel
          bookId={bookId}
          bookSlug={bookSlug}
          bookTitle={bookTitle}
          studyOverview={studyOverview}
          chapters={studyChapters}
          bookExamQuestions={bookExamQuestions}
          studyLanguage={studyLanguage}
          teachers={teachers}
          lessonVideos={lessonVideos}
          lessonAudios={lessonAudios}
          externalTopicId={jumpToStudyTopicId}
          preferredTeacherId={preferredTeacherId}
          onPreferredTeacherChange={setPreferredTeacherId}
          onJumpToPdfPage={handleJumpToPdfPage}
        />
      )}

      {/* Tab 1.5: Dedicated Teaching Videos Tab (Browse by Teacher + Same-Topic Switcher) */}
      {activeTab === "videos" && hasVideos && (
        <div className="space-y-4">
          {/* Teachers Selector Bar */}
          <div className="riwaq-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                  <Video className="w-4 h-4 text-[var(--gold)]" />
                  <span>اختر الأستاذ</span>
                </div>
                
              </div>
              
            </div>

            <div className="flex flex-wrap gap-2">
              {teachers.map((tr) => {
                const count = lessonVideos.filter(
                  (v) => v.teacherId === tr.id
                ).length;
                const isSelected = activeVideosTabTeacher?.id === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      setPreferredTeacherId(tr.id);
                      const firstVid = lessonVideos.find(
                        (v) => v.teacherId === tr.id
                      );
                      setSelectedVideoId(firstVid?.id ?? null);
                    }}
                    className={`px-4 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 border ${
                      isSelected
                        ? "bg-[var(--navy)] text-white border-[var(--navy)] shadow-xs"
                        : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                    }`}
                  >
                    <UserCheck
                      className={`w-3.5 h-3.5 ${
                        isSelected ? "text-[#E3C582]" : "text-[var(--gold)]"
                      }`}
                    />
                    <span>{tr.name}</span>
                    {tr.title && (
                      <span className="text-[11px] opacity-75 hidden sm:inline">
                        — {tr.title}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/15 dark:bg-white/15">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeVideosTabTeacher?.bio && (
              <p className="text-xs text-[var(--text-muted)] leading-relaxed pt-1 border-t border-[var(--border-soft)]">
                {activeVideosTabTeacher.bio}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Active Video Player Column */}
            <div className="lg:col-span-8 riwaq-card p-4 sm:p-6 space-y-3.5 sm:space-y-4">
              {activeTabVideo ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                        {activeTabVideo.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        {activeTabVideo.chapterId &&
                          chapterMap.get(activeTabVideo.chapterId) && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold">
                              {chapterMap.get(activeTabVideo.chapterId)!.title}
                            </span>
                          )}
                        {activeTabVideo.topicId &&
                          topicMap.get(activeTabVideo.topicId) && (
                            <span>
                              الموضوع: {topicMap.get(activeTabVideo.topicId)!.title}
                            </span>
                          )}
                      </div>
                    </div>

                    {activeTabVideo.topicId && hasStudyContent && (
                      <button
                        type="button"
                        onClick={() => {
                          setJumpToStudyTopicId(activeTabVideo.topicId);
                          setActiveTab("study");
                        }}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>افتح الشرح المكتوب والأسئلة</span>
                      </button>
                    )}
                  </div>

                  {/* Quick Switch between Teachers explaining THIS SAME topic */}
                  {sameTopicAlternateTeachers.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        تبديل الأستاذ على نفس الموضوع:
                      </span>
                      {sameTopicAlternateTeachers.map(({ teacher, video }) => {
                        const isCur = teacher.id === activeTabVideo.teacherId;
                        return (
                          <button
                            key={teacher.id}
                            type="button"
                            onClick={() => {
                              setPreferredTeacherId(teacher.id);
                              setSelectedVideoId(video.id);
                            }}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition border ${
                              isCur
                                ? "bg-[var(--gold)] text-white border-[var(--gold)]"
                                : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                            }`}
                          >
                            {teacher.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <RiwaqVideoPlayer
                    video={activeTabVideo}
                    teacherName={
                      teacherMap.get(activeTabVideo.teacherId)?.name
                    }
                    teacherTitle={
                      teacherMap.get(activeTabVideo.teacherId)?.title
                    }
                    bookTitle={bookTitle}
                    bookSlug={bookSlug}
                    topicTitle={
                      activeTabVideo.topicId
                        ? topicMap.get(activeTabVideo.topicId)?.title ?? null
                        : null
                    }
                    siblingSegments={tabSiblingSegments}
                    onSelectSegment={(seg) => setSelectedVideoId(seg.videoId)}
                  />
                </>
              ) : (
                <div className="text-center py-10 text-xs text-[var(--text-muted)]">
                  لا توجد دروس مرئية مضافة لهذا الأستاذ بعد.
                </div>
              )}
            </div>

            {/* Lessons Playlist Sidebar for Selected Teacher */}
            <aside className="lg:col-span-4 riwaq-card p-4 space-y-3 lg:sticky lg:top-22">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--gold-dark)]">
                  دروس {activeVideosTabTeacher?.name ?? "الكتاب"}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {teacherVideos.length} درس
                </span>
              </div>

              <div className="space-y-1.5 max-h-[64vh] overflow-y-auto pe-1">
                {teacherVideos.map((v, idx) => {
                  const isActive = activeTabVideo?.id === v.id;
                  const tp = v.topicId ? topicMap.get(v.topicId) : null;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVideoId(v.id)}
                      className={`w-full text-start rounded-2xl px-3 py-2.5 text-xs transition cursor-pointer border space-y-1 ${
                        isActive
                          ? "bg-[var(--gold)] text-white border-[var(--gold)] font-semibold shadow-xs"
                          : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {idx + 1}. {v.title}
                          </span>
                        </span>
                        {(v.startSeconds > 0 || v.endSeconds !== null) && (
                          <span
                            dir="ltr"
                            className="text-[10px] font-mono opacity-85 shrink-0 inline-flex items-center gap-0.5"
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {formatSeconds(v.startSeconds)}
                            {v.endSeconds !== null
                              ? `–${formatSeconds(v.endSeconds)}`
                              : ""}
                          </span>
                        )}
                      </div>
                      {tp && (
                        <div className="text-[10px] opacity-80 truncate ps-5">
                          {tp.title}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Tab 1.6: Dedicated Uploaded Audio Lectures Tab */}
      {activeTab === "audios" && hasAudios && (
        <div className="space-y-4">
          {/* Audio Teachers Selector Bar */}
          <div className="riwaq-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                  <Headphones className="w-4 h-4 text-[var(--gold)]" />
                  <span>اختر الأستاذ</span>
                </div>
                
              </div>
              
            </div>

            <div className="flex flex-wrap gap-2">
              {audioTeachersList.map((tr) => {
                const count = lessonAudios.filter(
                  (a) => a.teacherId === tr.id
                ).length;
                const isSelected = activeAudiosTabTeacher?.id === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      setPreferredTeacherId(tr.id);
                      const firstAud = lessonAudios.find(
                        (a) => a.teacherId === tr.id
                      );
                      setSelectedAudioId(firstAud?.id ?? null);
                    }}
                    className={`px-4 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 border ${
                      isSelected
                        ? "bg-[var(--navy)] text-white border-[var(--navy)] shadow-xs"
                        : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                    }`}
                  >
                    <UserCheck
                      className={`w-3.5 h-3.5 ${
                        isSelected ? "text-[#E3C582]" : "text-[var(--gold)]"
                      }`}
                    />
                    <span>{tr.name}</span>
                    {tr.title && (
                      <span className="text-[11px] opacity-75 hidden sm:inline">
                        — {tr.title}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/15 dark:bg-white/15">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Active Audio Player Column */}
            <div className="lg:col-span-8 riwaq-card p-4 sm:p-6 space-y-3.5 sm:space-y-4">
              {activeTabAudio ? (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                        {activeTabAudio.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        {activeTabAudio.chapterId &&
                          chapterMap.get(activeTabAudio.chapterId) && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold">
                              {chapterMap.get(activeTabAudio.chapterId)!.title}
                            </span>
                          )}
                        {activeTabAudio.topicId &&
                          topicMap.get(activeTabAudio.topicId) && (
                            <span>
                              الموضوع: {topicMap.get(activeTabAudio.topicId)!.title}
                            </span>
                          )}
                      </div>
                    </div>

                    {activeTabAudio.topicId && hasStudyContent && (
                      <button
                        type="button"
                        onClick={() => {
                          setJumpToStudyTopicId(activeTabAudio.topicId);
                          setActiveTab("study");
                        }}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] text-[var(--gold-dark)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>افتح الشرح المكتوب والأسئلة</span>
                      </button>
                    )}
                  </div>

                  {/* Quick Switch between Teachers explaining THIS SAME topic by Audio */}
                  {sameTopicAlternateAudioTeachers.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        تبديل الأستاذ الصوتي على نفس الموضوع:
                      </span>
                      {sameTopicAlternateAudioTeachers.map(({ teacher, audio }) => {
                        const isCur = teacher.id === activeTabAudio.teacherId;
                        return (
                          <button
                            key={teacher.id}
                            type="button"
                            onClick={() => {
                              setPreferredTeacherId(teacher.id);
                              setSelectedAudioId(audio.id);
                            }}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition border ${
                              isCur
                                ? "bg-[var(--gold)] text-white border-[var(--gold)]"
                                : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                            }`}
                          >
                            {teacher.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <RiwaqAudioPlayer
                    audio={activeTabAudio}
                    teacherName={
                      teacherMap.get(activeTabAudio.teacherId)?.name
                    }
                    teacherTitle={
                      teacherMap.get(activeTabAudio.teacherId)?.title
                    }
                    bookTitle={bookTitle}
                    bookSlug={bookSlug}
                    topicTitle={
                      activeTabAudio.topicId
                        ? topicMap.get(activeTabAudio.topicId)?.title ?? null
                        : null
                    }
                    siblingSegments={tabSiblingAudioSegments}
                    onSelectSegment={(seg) => setSelectedAudioId(seg.audioId)}
                  />
                </>
              ) : (
                <div className="text-center py-10 text-xs text-[var(--text-muted)]">
                  لا توجد دروس صوتية مضافة لهذا الأستاذ بعد.
                </div>
              )}
            </div>

            {/* Audio Lessons Playlist Sidebar */}
            <aside className="lg:col-span-4 riwaq-card p-4 space-y-3 lg:sticky lg:top-22">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--gold-dark)]">
                  صوتيات {activeAudiosTabTeacher?.name ?? "الكتاب"}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {teacherAudios.length} درس
                </span>
              </div>

              <div className="space-y-1.5 max-h-[64vh] overflow-y-auto pe-1">
                {teacherAudios.map((a, idx) => {
                  const isActive = activeTabAudio?.id === a.id;
                  const tp = a.topicId ? topicMap.get(a.topicId) : null;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedAudioId(a.id)}
                      className={`w-full text-start rounded-2xl px-3 py-2.5 text-xs transition cursor-pointer border space-y-1 ${
                        isActive
                          ? "bg-[var(--gold)] text-white border-[var(--gold)] font-semibold shadow-xs"
                          : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 min-w-0">
                          <Headphones className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {idx + 1}. {a.title}
                          </span>
                        </span>
                        {(a.startSeconds > 0 || a.endSeconds !== null) && (
                          <span
                            dir="ltr"
                            className="text-[10px] font-mono opacity-85 shrink-0 inline-flex items-center gap-0.5"
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {formatSeconds(a.startSeconds)}
                            {a.endSeconds !== null
                              ? `–${formatSeconds(a.endSeconds)}`
                              : ""}
                          </span>
                        )}
                      </div>
                      {tp && (
                        <div className="text-[10px] opacity-80 truncate ps-5">
                          {tp.title}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Tab 2: PDF Volumes & Smart Mobile/Desktop Reader */}
      {activeTab === "pdf" && (
        <div className="riwaq-card p-4 sm:p-6 space-y-5">
          {sortedVolumes.length > 1 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                {t.book.volumesHeading}
              </div>
              <div className="flex flex-wrap gap-2">
                {sortedVolumes.map((vol, idx) => {
                  const selected = idx === selectedVolIdx;
                  return (
                    <button
                      key={vol.id}
                      type="button"
                      onClick={() => {
                        setSelectedVolIdx(idx);
                        setPdfPageAnchor(null);
                      }}
                      className={`px-4 py-2 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-2 ${
                        selected
                          ? "bg-[var(--navy)] text-white"
                          : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor: vol.pdfPath
                            ? "var(--gold)"
                            : "#9A9AA3",
                        }}
                      />
                      <span>{vol.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeVolume ? (
            <div className="space-y-4">
              {/* Volume Info & Actions Bar (Desktop & Tablet) */}
              <div className="riwaq-pill rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-base text-[var(--text-main)]">
                    {activeVolume.title}
                    {pdfPageAnchor
                      ? ` — ${t.common.pageAbbr} ${pdfPageAnchor}`
                      : ""}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1 flex flex-wrap items-center gap-3">
                    {activeVolume.pageCount && (
                      <span>
                        {activeVolume.pageCount} {t.common.pagesWord}
                      </span>
                    )}
                    {activeVolume.pdfSizeBytes && (
                      <span>
                        {t.common.sizeLabel}:{" "}
                        {formatBytesLocalized(activeVolume.pdfSizeBytes, locale)}
                      </span>
                    )}
                    <span>
                      {activePdfUrl ? t.book.pdfAvailable : t.book.pdfMissing}
                    </span>
                  </div>
                </div>

                <div className="hidden md:flex flex-wrap items-center gap-2">
                  {activePdfUrl && activePdfHref && (
                    <>
                      <a
                        href={getDownloadHref(
                          activePdfUrl,
                          `${bookTitle} - ${activeVolume.title}.pdf`
                        )}
                        download={`${bookTitle} - ${activeVolume.title}.pdf`}
                        className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95 transition"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        <Download className="w-4 h-4" />
                        <span>{t.book.directDownload}</span>
                      </a>
                      <a
                        href={activePdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2.5 rounded-2xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)] transition inline-flex items-center gap-1.5"
                      >
                        <Maximize2 className="w-4 h-4 text-[var(--gold)]" />
                        <span>{t.book.openFullscreen}</span>
                      </a>
                    </>
                  )}
                  {activeTelegram && (
                    <a
                      href={activeTelegram}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:opacity-95 transition"
                      style={{ backgroundColor: "var(--navy)" }}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{t.common.viaTelegram}</span>
                    </a>
                  )}
                </div>
              </div>

              {activePdfUrl && activePdfHref ? (
                <>
                  {/* Mobile Native PDF Launch Card (< md) — avoids iOS Safari frozen-page-1 iframe bug */}
                  <div className="md:hidden riwaq-pill rounded-3xl p-5 text-center space-y-4">
                    <div
                      className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
                      style={{ backgroundColor: "var(--gold-soft)" }}
                    >
                      <BookOpen className="w-7 h-7 text-[var(--gold)]" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="font-bold text-base text-[var(--text-main)]">
                        {t.book.mobilePdfTitle}
                        {pdfPageAnchor
                          ? ` (${t.common.pageAbbr} ${pdfPageAnchor})`
                          : ""}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                        {t.book.mobilePdfDesc}
                      </p>
                    </div>
                    <div className="space-y-2.5">
                      {readerHref && (
                        <a
                          href={readerHref}
                          className="w-full py-3 rounded-2xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition shadow-xs"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <PenLine className="w-4 h-4" />
                          <span>{rt.openReader}</span>
                        </a>
                      )}
                      <a
                        href={activePdfHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={
                          readerHref
                            ? "w-full py-2.5 rounded-2xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] inline-flex items-center justify-center gap-1.5"
                            : "w-full py-3 rounded-2xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-95 transition shadow-xs"
                        }
                        style={readerHref ? undefined : { backgroundColor: "var(--gold)" }}
                      >
                        <Maximize2 className="w-4 h-4" />
                        <span>{readerHref ? rt.openExternal : t.book.openPdfNow}</span>
                      </a>

                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={getDownloadHref(
                            activePdfUrl,
                            `${bookTitle} - ${activeVolume.title}.pdf`
                          )}
                          download={`${bookTitle} - ${activeVolume.title}.pdf`}
                          className={`py-2.5 rounded-2xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] inline-flex items-center justify-center gap-1.5 ${
                            !activeTelegram ? "col-span-2" : ""
                          }`}
                        >
                          <Download className="w-4 h-4 text-[var(--gold)]" />
                          <span>{t.book.directDownload}</span>
                        </a>
                        {activeTelegram && (
                          <a
                            href={activeTelegram}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
                            style={{ backgroundColor: "var(--navy)" }}
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{t.common.viaTelegram}</span>
                          </a>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowMobileInlinePdf((v) => !v)}
                        className="text-xs font-medium text-[var(--gold-dark)] underline pt-1 cursor-pointer"
                      >
                        {showMobileInlinePdf
                          ? t.book.hideInlinePreview
                          : t.book.showInlinePreview}
                      </button>
                    </div>
                  </div>

                  {readerHref && (
                    <a
                      href={readerHref}
                      className="hidden md:flex items-center gap-3 rounded-3xl p-4 border border-[var(--gold)] bg-[var(--gold-soft)] hover:opacity-95 transition"
                    >
                      <span className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[var(--gold)] text-white shrink-0">
                        <PenLine className="w-5 h-5" aria-hidden />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-[var(--gold-dark)]">{rt.openReader}</span>
                        <span className="block text-xs text-[var(--text-main)]">{rt.openReaderHint}</span>
                      </span>
                    </a>
                  )}
                  {bookSlug && teacherLayers.length > 0 && (
                    <div className="rounded-3xl p-4 border border-blue-500/30 bg-blue-500/5 space-y-2">
                      <p className="flex items-center gap-2 text-sm font-bold text-blue-700 dark:text-blue-300">
                        <Layers className="w-4 h-4" aria-hidden />
                        {rt.teachersLayers}
                      </p>
                      <ul className="space-y-1.5">
                        {teacherLayers.map((l) => (
                          <li key={l.token}>
                            <a
                              href={`/books/${bookSlug}/read?share=${l.token}`}
                              className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 bg-[var(--surface)] border border-[var(--border-soft)] hover:border-blue-500 transition"
                            >
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold truncate">{l.title || rt.layerBy(l.ownerName)}</span>
                                <span className="block text-[11px] text-[var(--text-muted)]">
                                  {l.ownerName} · {rt.pagesRange(l.pageFrom, l.pageTo)}
                                </span>
                              </span>
                              <span className="text-xs font-bold text-blue-700 dark:text-blue-300 shrink-0">{rt.openReader}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {/* Desktop Inline PDF Reader (always visible on md+, optional on mobile) */}
                  <div
                    className={`${
                      showMobileInlinePdf ? "block" : "hidden md:block"
                    } rounded-3xl overflow-hidden border border-[var(--border-soft)] bg-black/5`}
                  >
                    <iframe
                      key={`${activeVolume.id}-${pdfPageAnchor ?? 0}`}
                      src={
                        pdfPageAnchor
                          ? `${activePdfUrl}#page=${pdfPageAnchor}&view=FitH`
                          : `${activePdfUrl}#view=FitH`
                      }
                      title={`${bookTitle} - ${activeVolume.title}`}
                      className="w-full h-[72vh] min-h-[520px] bg-white"
                    />
                  </div>
                </>
              ) : (
                <div className="rounded-3xl border border-dashed border-[var(--border-soft)] p-10 text-center space-y-2">
                  <FileText className="w-10 h-10 mx-auto text-[var(--gold)] opacity-70" />
                  <div className="font-bold text-sm text-[var(--text-main)]">
                    {t.book.noPdfTitle}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                    {t.book.noPdfDesc}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              {t.book.noVolumes}
            </div>
          )}
        </div>
      )}

      {/* Supplements: shown under the book PDF */}
      {activeTab === "pdf" && supplements.length > 0 && (
        <div className="riwaq-card p-5 sm:p-6 space-y-4">
          <h2 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--gold)]" aria-hidden />
            <span>{t.book.tabSupplements}</span>
          </h2>
          {supplements.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[var(--border-soft)] p-10 text-center space-y-2">
              <Sparkles className="w-10 h-10 mx-auto text-[var(--gold)] opacity-70" />
              <div className="font-bold text-sm text-[var(--text-main)]">
                {t.book.noSupplementsTitle}
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t.book.noSupplementsDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {supplements.map((sup) => {
                const fileUrl = getFileUrl(sup.filePath);
                const isImage =
                  sup.mimeType?.startsWith("image/") ||
                  Boolean(sup.filePath?.match(/\.(svg|png|jpe?g|webp)$/i));
                const isPdf =
                  sup.mimeType === "application/pdf" ||
                  Boolean(sup.filePath?.endsWith(".pdf"));

                return (
                  <div
                    key={sup.id}
                    className="riwaq-pill rounded-3xl p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="px-3 py-1 rounded-full text-xs font-medium text-white"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          {getSupplementLabelLocalized(sup.type, locale)}
                        </span>
                        {sup.fileSizeBytes && (
                          <span className="text-xs text-[var(--text-muted)]">
                            {formatBytesLocalized(sup.fileSizeBytes, locale)}
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-bold text-base text-[var(--text-main)]">
                          {sup.title}
                        </h3>
                        {sup.description && (
                          <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                            {sup.description}
                          </p>
                        )}
                      </div>

                      {fileUrl && isImage && (
                        <button
                          type="button"
                          onClick={() => setPreviewSupplement(sup)}
                          className="block w-full rounded-2xl overflow-hidden border border-[var(--border-soft)] bg-white cursor-pointer hover:opacity-95 transition"
                        >
                          <img
                            src={fileUrl}
                            alt={sup.title}
                            className="w-full max-h-56 object-contain p-2"
                          />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-soft)]">
                      {fileUrl && (isImage || isPdf) && (
                        <button
                          type="button"
                          onClick={() => setPreviewSupplement(sup)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer inline-flex items-center gap-1.5"
                          style={{ backgroundColor: "var(--gold)" }}
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>{t.common.preview}</span>
                        </button>
                      )}
                      {fileUrl && (
                        <a
                          href={getDownloadHref(fileUrl, sup.title)}
                          download
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft text-[var(--text-main)] inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[var(--gold)]" />
                          <span>{t.common.download}</span>
                        </a>
                      )}
                      {sup.telegramUrl && (
                        <a
                          href={sup.telegramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1.5"
                          style={{ backgroundColor: "var(--navy)" }}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{t.common.telegram}</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Lightbox Modal for Supplement Preview */}
      {previewSupplement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="relative w-full max-w-4xl max-h-[90vh] riwaq-card overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[var(--border-soft)] flex items-center justify-between gap-3">
              <div className="font-bold text-sm text-[var(--text-main)]">
                {previewSupplement.title}
              </div>
              <button
                type="button"
                onClick={() => setPreviewSupplement(null)}
                aria-label={t.common.close}
                className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-white">
              {previewSupplement.filePath?.endsWith(".pdf") ? (
                <iframe
                  src={getFileUrl(previewSupplement.filePath) ?? ""}
                  title={previewSupplement.title}
                  className="w-full h-[70vh]"
                />
              ) : (
                <img
                  src={getFileUrl(previewSupplement.filePath) ?? ""}
                  alt={previewSupplement.title}
                  className="w-full h-auto max-h-[75vh] object-contain mx-auto"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
