"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  BadgeCheck,
  ClipboardCheck,
  FileText,
  Flag,
  Globe,
  GraduationCap,
  Headphones,
  List,
  ListChecks,
  MoreHorizontal,
  PlayCircle,
  Search,
  Sparkles,
  Video,
  X,
} from "lucide-react";
import { MarkdownContent } from "./markdown-content";
import { ReportErrorDialog } from "./report-error-dialog";
import { BookQuestions, StudyContentView } from "./study-content-view";
import type { StudyContent } from "@/lib/study-content";
import { QuizRunner, type StudyQuizQuestion } from "./quiz-runner";
import {
  RiwaqVideoPlayer,
  type SiblingSegmentItem,
} from "./riwaq-video-player";
import { RiwaqAudioPlayer } from "./riwaq-audio-player";
import { useI18n } from "./i18n-provider";
import { getLocaleDir, LOCALE_META, type Locale } from "@/lib/i18n";
import {
  formatSeconds,
  type BookTeacherView,
  type LessonVideoView,
} from "@/lib/video";
import type { LessonAudioView, SiblingAudioSegmentItem } from "@/lib/audio";

export interface StudyTopicView {
  id: number;
  chapterId: number;
  title: string;
  pageStart: number | null;
  pageEnd: number | null;
  originalText: string | null;
  summary: string | null;
  explanation: string;
  /** Paragraph-by-paragraph content; when set it replaces the flat fields below. */
  content?: StudyContent | null;
  /** Set when a teacher approved this topic: their name, or "" if unnamed. */
  reviewedBy?: string;
  keyPoints: string[];
  terms: Array<{ term: string; definition: string }>;
  questions: StudyQuizQuestion[];
}

export interface StudyChapterView {
  id: number;
  volumeNumber: number | null;
  title: string;
  summary: string | null;
  pageStart: number | null;
  topics: StudyTopicView[];
  examQuestions: StudyQuizQuestion[];
}

type ActiveExamState =
  | null
  | {
      mode: "topic";
      topicId: number;
      title: string;
      subtitle: string;
      questions: StudyQuizQuestion[];
    }
  | {
      mode: "chapter";
      chapterId: number;
      title: string;
      subtitle: string;
      questions: StudyQuizQuestion[];
    }
  | {
      mode: "book";
      title: string;
      subtitle: string;
      questions: StudyQuizQuestion[];
    };

type FontSizePreset = "sm" | "md" | "lg";
const FONT_SIZE_KEY = "riwaq-study-font-size";

export function StudyModePanel({
  bookId,
  bookSlug = null,
  bookTitle,
  studyOverview,
  chapters,
  bookExamQuestions,
  studyLanguage = "ar",
  teachers = [],
  lessonVideos = [],
  lessonAudios = [],
  externalTopicId = null,
  preferredTeacherId = null,
  onPreferredTeacherChange,
  onJumpToPdfPage,
}: {
  bookId: number;
  bookSlug?: string | null;
  bookTitle: string;
  studyOverview: string | null;
  chapters: StudyChapterView[];
  bookExamQuestions: StudyQuizQuestion[];
  studyLanguage?: Locale;
  teachers?: BookTeacherView[];
  lessonVideos?: LessonVideoView[];
  lessonAudios?: LessonAudioView[];
  externalTopicId?: number | null;
  preferredTeacherId?: number | null;
  onPreferredTeacherChange?: (teacherId: number) => void;
  onJumpToPdfPage: (page: number, volumeNumber?: number | null) => void;
}) {
  const { locale, isRtl, t } = useI18n();
  const contentDir = getLocaleDir(studyLanguage);
  const showFallbackNotice = chapters.length > 0 && studyLanguage !== locale;
  const readerTopRef = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState<{ topicId: number; title: string; quote: string } | null>(null);

  function openReport(topicId: number, title: string) {
    const sel = typeof window !== "undefined" ? window.getSelection()?.toString().trim() ?? "" : "";
    setReport({ topicId, title, quote: sel.slice(0, 1500) });
  }

  const allTopics = useMemo(
    () => chapters.flatMap((c) => c.topics),
    [chapters]
  );

  const [selectedTopicId, setSelectedTopicId] = useState<number | null>(
    allTopics[0]?.id ?? null
  );
  const [collapsedChapters, setCollapsedChapters] = useState<Set<number>>(
    new Set()
  );
  const [activeExam, setActiveExam] = useState<ActiveExamState>(null);
  const [completedTopicIds, setCompletedTopicIds] = useState<number[]>([]);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [tocQuery, setTocQuery] = useState("");
  const [fontSize, setFontSize] = useState<FontSizePreset>("md");
  const [localTeacherId, setLocalTeacherId] = useState<number | null>(
    preferredTeacherId
  );
  const [selectedPartVideoId, setSelectedPartVideoId] = useState<number | null>(
    null
  );
  // One lecture block per topic: collapsed until the student asks for it.
  const [lectureOpen, setLectureOpen] = useState(false);
  const [lectureKind, setLectureKind] = useState<"video" | "audio">("video");
  const [selectedPartAudioId, setSelectedPartAudioId] = useState<number | null>(
    null
  );

  const storageKey = `riwaq-study-progress-${bookId}`;
  const lastTopicKey = `riwaq-study-last-topic-${bookId}`;
  const teacherPrefKey = `riwaq-preferred-teacher-${bookId}`;

  useEffect(() => {
    if (preferredTeacherId !== null) setLocalTeacherId(preferredTeacherId);
  }, [preferredTeacherId]);

  useEffect(() => {
    if (externalTopicId && allTopics.some((tp) => tp.id === externalTopicId)) {
      setSelectedTopicId(externalTopicId);
      setActiveExam(null);
    }
  }, [externalTopicId, allTopics]);

  useEffect(() => {
    try {
      const savedTeacher = Number(localStorage.getItem(teacherPrefKey));
      if (Number.isInteger(savedTeacher) && savedTeacher > 0) {
        setLocalTeacherId((prev) => prev ?? savedTeacher);
      }
    } catch {
      // ignore
    }
  }, [teacherPrefKey]);

  function chooseTeacher(teacherId: number) {
    setLocalTeacherId(teacherId);
    setSelectedPartVideoId(null);
    onPreferredTeacherChange?.(teacherId);
    try {
      localStorage.setItem(teacherPrefKey, String(teacherId));
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCompletedTopicIds(parsed);
      }
      const savedLast = localStorage.getItem(lastTopicKey);
      if (savedLast) {
        const numId = Number(savedLast);
        if (allTopics.some((tp) => tp.id === numId)) {
          setSelectedTopicId(numId);
        }
      }
      const savedFont = localStorage.getItem(FONT_SIZE_KEY);
      if (savedFont === "sm" || savedFont === "md" || savedFont === "lg") {
        setFontSize(savedFont);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey, lastTopicKey, allTopics]);

  function selectTopicAndScroll(topicId: number, shouldScroll = false) {
    setSelectedTopicId(topicId);
    setActiveExam(null);
    setMobileTocOpen(false);
    try {
      localStorage.setItem(lastTopicKey, String(topicId));
    } catch {
      // ignore
    }
    if (shouldScroll) {
      window.requestAnimationFrame(() => {
        readerTopRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    }
  }

  function changeFontSize(dir: "down" | "up") {
    const order: FontSizePreset[] = ["sm", "md", "lg"];
    const idx = order.indexOf(fontSize);
    const next =
      dir === "up"
        ? order[Math.min(order.length - 1, idx + 1)]
        : order[Math.max(0, idx - 1)];
    setFontSize(next);
    try {
      localStorage.setItem(FONT_SIZE_KEY, next);
    } catch {
      // ignore
    }
  }

  function persistCompleted(nextIds: number[]) {
    setCompletedTopicIds(nextIds);
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextIds));
    } catch {
      // ignore storage errors
    }
  }

  function markTopicCompleted(topicId: number) {
    if (!completedTopicIds.includes(topicId)) {
      persistCompleted([...completedTopicIds, topicId]);
    }
  }

  function toggleTopicCompleted(topicId: number) {
    if (completedTopicIds.includes(topicId)) {
      persistCompleted(completedTopicIds.filter((id) => id !== topicId));
    } else {
      persistCompleted([...completedTopicIds, topicId]);
    }
  }

  const selectedTopic = useMemo(
    () => allTopics.find((tp) => tp.id === selectedTopicId) ?? allTopics[0] ?? null,
    [allTopics, selectedTopicId]
  );

  const selectedChapter = useMemo(
    () =>
      selectedTopic
        ? chapters.find((c) => c.id === selectedTopic.chapterId) ?? null
        : null,
    [chapters, selectedTopic]
  );

  const selectedTopicIndex = selectedTopic
    ? allTopics.findIndex((tp) => tp.id === selectedTopic.id)
    : -1;

  // Map topicId -> title & count of teaching videos for quick TOC badges
  const topicTitleMap = useMemo(
    () => new Map(allTopics.map((tp) => [tp.id, tp.title])),
    [allTopics]
  );

  const topicVideoCountMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const v of lessonVideos) {
      if (v.topicId !== null) {
        m.set(v.topicId, (m.get(v.topicId) ?? 0) + 1);
      }
    }
    return m;
  }, [lessonVideos]);

  const topicAudioCountMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const a of lessonAudios) {
      if (a.topicId !== null) {
        m.set(a.topicId, (m.get(a.topicId) ?? 0) + 1);
      }
    }
    return m;
  }, [lessonAudios]);

  const teacherMap = useMemo(
    () => new Map(teachers.map((tr) => [tr.id, tr])),
    [teachers]
  );

  // Videos matching the currently selected topic (or fallback chapter-level videos)
  const { matchingVideos, isChapterFallbackVideo } = useMemo(() => {
    if (!selectedTopic) {
      return { matchingVideos: [] as LessonVideoView[], isChapterFallbackVideo: false };
    }
    const direct = lessonVideos.filter((v) => v.topicId === selectedTopic.id);
    if (direct.length > 0) {
      return { matchingVideos: direct, isChapterFallbackVideo: false };
    }
    if (selectedChapter) {
      const chLevel = lessonVideos.filter(
        (v) => v.topicId === null && v.chapterId === selectedChapter.id
      );
      if (chLevel.length > 0) {
        return { matchingVideos: chLevel, isChapterFallbackVideo: true };
      }
    }
    return { matchingVideos: [] as LessonVideoView[], isChapterFallbackVideo: false };
  }, [lessonVideos, selectedTopic, selectedChapter]);

  // Teachers who have a video explanation for this topic/part
  const lessonTeachers = useMemo(() => {
    const seen = new Set<number>();
    const list: BookTeacherView[] = [];
    for (const v of matchingVideos) {
      if (!seen.has(v.teacherId)) {
        seen.add(v.teacherId);
        const tr = teacherMap.get(v.teacherId);
        if (tr) list.push(tr);
      }
    }
    return list;
  }, [matchingVideos, teacherMap]);

  const activeTeacher = useMemo(() => {
    if (lessonTeachers.length === 0) return null;
    if (localTeacherId !== null) {
      const found = lessonTeachers.find((tr) => tr.id === localTeacherId);
      if (found) return found;
    }
    return lessonTeachers[0] ?? null;
  }, [lessonTeachers, localTeacherId]);

  const activeTeacherParts = useMemo(() => {
    if (!activeTeacher) return [];
    return matchingVideos.filter((v) => v.teacherId === activeTeacher.id);
  }, [matchingVideos, activeTeacher]);

  const activeVideo = useMemo(() => {
    if (activeTeacherParts.length === 0) return null;
    if (selectedPartVideoId !== null) {
      const found = activeTeacherParts.find((v) => v.id === selectedPartVideoId);
      if (found) return found;
    }
    return activeTeacherParts[0] ?? null;
  }, [activeTeacherParts, selectedPartVideoId]);

  // All segments split from the SAME YouTube/direct video for this teacher
  const siblingSegments: SiblingSegmentItem[] = useMemo(() => {
    if (!activeVideo) return [];
    const sameMedia = lessonVideos
      .filter(
        (v) =>
          v.teacherId === activeVideo.teacherId &&
          (activeVideo.youtubeId
            ? v.youtubeId === activeVideo.youtubeId
            : v.videoUrl === activeVideo.videoUrl)
      )
      .sort((a, b) => a.startSeconds - b.startSeconds || a.sortOrder - b.sortOrder);

    return sameMedia.map((v) => ({
      videoId: v.id,
      topicId: v.topicId,
      title: v.title,
      topicTitle: v.topicId ? topicTitleMap.get(v.topicId) ?? null : null,
      startSeconds: v.startSeconds,
      endSeconds: v.endSeconds,
    }));
  }, [activeVideo, lessonVideos, topicTitleMap]);

  // Audios matching the currently selected topic (or fallback chapter-level audios)
  const { matchingAudios, isChapterFallbackAudio } = useMemo(() => {
    if (!selectedTopic) {
      return { matchingAudios: [] as LessonAudioView[], isChapterFallbackAudio: false };
    }
    const direct = lessonAudios.filter((a) => a.topicId === selectedTopic.id);
    if (direct.length > 0) {
      return { matchingAudios: direct, isChapterFallbackAudio: false };
    }
    if (selectedChapter) {
      const chLevel = lessonAudios.filter(
        (a) => a.topicId === null && a.chapterId === selectedChapter.id
      );
      if (chLevel.length > 0) {
        return { matchingAudios: chLevel, isChapterFallbackAudio: true };
      }
    }
    return { matchingAudios: [] as LessonAudioView[], isChapterFallbackAudio: false };
  }, [lessonAudios, selectedTopic, selectedChapter]);

  const lessonAudioTeachers = useMemo(() => {
    const seen = new Set<number>();
    const list: BookTeacherView[] = [];
    for (const a of matchingAudios) {
      if (!seen.has(a.teacherId)) {
        seen.add(a.teacherId);
        const tr = teacherMap.get(a.teacherId);
        if (tr) list.push(tr);
      }
    }
    return list;
  }, [matchingAudios, teacherMap]);

  const activeAudioTeacher = useMemo(() => {
    if (lessonAudioTeachers.length === 0) return null;
    if (localTeacherId !== null) {
      const found = lessonAudioTeachers.find((tr) => tr.id === localTeacherId);
      if (found) return found;
    }
    return lessonAudioTeachers[0] ?? null;
  }, [lessonAudioTeachers, localTeacherId]);

  const activeTeacherAudioParts = useMemo(() => {
    if (!activeAudioTeacher) return [];
    return matchingAudios.filter((a) => a.teacherId === activeAudioTeacher.id);
  }, [matchingAudios, activeAudioTeacher]);

  const activeAudio = useMemo(() => {
    if (activeTeacherAudioParts.length === 0) return null;
    if (selectedPartAudioId !== null) {
      const found = activeTeacherAudioParts.find((a) => a.id === selectedPartAudioId);
      if (found) return found;
    }
    return activeTeacherAudioParts[0] ?? null;
  }, [activeTeacherAudioParts, selectedPartAudioId]);

  const siblingAudioSegments: SiblingAudioSegmentItem[] = useMemo(() => {
    if (!activeAudio) return [];
    return lessonAudios
      .filter(
        (a) =>
          a.teacherId === activeAudio.teacherId &&
          a.filePath === activeAudio.filePath
      )
      .sort((a, b) => a.startSeconds - b.startSeconds || a.sortOrder - b.sortOrder)
      .map((a) => ({
        audioId: a.id,
        topicId: a.topicId,
        title: a.title,
        topicTitle: a.topicId ? topicTitleMap.get(a.topicId) ?? null : null,
        startSeconds: a.startSeconds,
        endSeconds: a.endSeconds,
      }));
  }, [activeAudio, lessonAudios, topicTitleMap]);

  // Reset chosen part when switching topic
  useEffect(() => {
    setSelectedPartVideoId(null);
    setSelectedPartAudioId(null);
  }, [selectedTopic?.id]);

  const filteredChapters = useMemo(() => {
    const q = tocQuery.trim().toLowerCase();
    if (!q) return chapters;
    return chapters
      .map((ch) => {
        const chapterMatches = ch.title.toLowerCase().includes(q);
        const matchingTopics = chapterMatches
          ? ch.topics
          : ch.topics.filter((tp) => tp.title.toLowerCase().includes(q));
        return { ...ch, topics: matchingTopics };
      })
      .filter((ch) => ch.topics.length > 0);
  }, [chapters, tocQuery]);

  const fullBookQuestionsPool = useMemo(() => {
    const list: StudyQuizQuestion[] = [
      ...bookExamQuestions.map((q) => ({
        ...q,
        sourceLabel: t.study.sourceBookQuestion,
      })),
    ];
    for (const ch of chapters) {
      for (const q of ch.examQuestions) {
        list.push({ ...q, sourceLabel: ch.title });
      }
      for (const tp of ch.topics) {
        for (const q of tp.questions) {
          list.push({ ...q, sourceLabel: tp.title });
        }
      }
    }
    return list;
  }, [chapters, bookExamQuestions, t.study.sourceBookQuestion]);

  function openTopicExam(tp: StudyTopicView) {
    setMobileTocOpen(false);
    setActiveExam({
      mode: "topic",
      topicId: tp.id,
      title: `${t.study.topicExamTitlePrefix} ${tp.title}`,
      subtitle: `${tp.questions.length} ${t.study.topicExamSubtitleSuffix}`,
      questions: tp.questions,
    });
    window.requestAnimationFrame(() => {
      readerTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openChapterExam(ch: StudyChapterView) {
    setMobileTocOpen(false);
    const pool: StudyQuizQuestion[] = [
      ...ch.examQuestions.map((q) => ({
        ...q,
        sourceLabel: t.study.sourceChapterQuestion,
      })),
      ...ch.topics.flatMap((tp) =>
        tp.questions.map((q) => ({ ...q, sourceLabel: tp.title }))
      ),
    ];
    setActiveExam({
      mode: "chapter",
      chapterId: ch.id,
      title: `${t.study.chapterExamTitlePrefix} ${ch.title}`,
      subtitle: `${t.study.chapterExamSubtitlePrefix} (${pool.length} ${t.study.availableSuffix})`,
      questions: pool,
    });
    window.requestAnimationFrame(() => {
      readerTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openFullBookExam() {
    setMobileTocOpen(false);
    setActiveExam({
      mode: "book",
      title: `${t.study.bookExamTitlePrefix} ${bookTitle}`,
      subtitle: `${t.study.bookExamSubtitlePrefix} (${fullBookQuestionsPool.length} ${t.study.availableSuffix})`,
      questions: fullBookQuestionsPool,
    });
    window.requestAnimationFrame(() => {
      readerTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  if (chapters.length === 0) {
    return (
      <div className="riwaq-card p-10 text-center space-y-3">
        <GraduationCap className="w-11 h-11 mx-auto text-[var(--gold)] opacity-70" />
        <div className="font-bold text-base text-[var(--text-main)]">
          {t.study.emptyTitle}
        </div>
        <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
          {t.study.emptyDesc}
        </p>
      </div>
    );
  }

  const progressPct =
    allTopics.length > 0
      ? Math.round((completedTopicIds.length / allTopics.length) * 100)
      : 0;

  const hasNextTopic =
    selectedTopicIndex >= 0 && selectedTopicIndex < allTopics.length - 1;

  // Moving on counts as having read the topic.
  function goToNextTopic() {
    if (!hasNextTopic || !selectedTopic) return;
    markTopicCompleted(selectedTopic.id);
    selectTopicAndScroll(allTopics[selectedTopicIndex + 1]!.id, true);
  }

  const chapterQuestionCount = selectedChapter
    ? selectedChapter.examQuestions.length +
      selectedChapter.topics.reduce((acc, tp) => acc + tp.questions.length, 0)
    : 0;

  const fontScaleClass =
    fontSize === "lg"
      ? "text-[16.5px] sm:text-[17px] leading-9"
      : fontSize === "sm"
      ? "text-[13.5px] sm:text-sm leading-7"
      : "text-sm sm:text-[15px] leading-8";

  function renderTocBody(isMobileSheet: boolean) {
    return (
      <div className="space-y-3">
        {/* Reading progress */}
        <div className="space-y-1.5 px-1">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>
              {completedTopicIds.length} {t.study.ofWord} {allTopics.length}{" "}
              {t.study.topicsWord}
            </span>
            <span className="font-semibold text-[var(--gold-dark)]">{progressPct}%</span>
          </div>
          <div
            className="w-full h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden"
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t.study.progressLabel}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: "var(--gold)" }}
            />
          </div>
        </div>

        {allTopics.length > 6 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={tocQuery}
              onChange={(e) => setTocQuery(e.target.value)}
              placeholder={t.study.searchTocPlaceholder}
              aria-label={t.study.searchTocPlaceholder}
              className="w-full min-w-0 riwaq-pill-soft rounded-xl ps-8 pe-3 py-2 text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            />
          </div>
        )}

        <div
          className={`overflow-y-auto pe-1 divide-y divide-[var(--border-soft)] ${
            isMobileSheet ? "max-h-[60vh]" : "max-h-[62vh]"
          }`}
        >
          {filteredChapters.length === 0 ? (
            <div className="text-center py-6 text-xs text-[var(--text-muted)]">
              {t.study.noTocMatch}
            </div>
          ) : (
            filteredChapters.map((ch, chIdx) => {
              const isCollapsed = !tocQuery.trim() && collapsedChapters.has(ch.id);
              const doneInChapter = ch.topics.filter((tp) =>
                completedTopicIds.includes(tp.id)
              ).length;

              return (
                <div key={ch.id} className="py-2">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() =>
                      setCollapsedChapters((prev) => {
                        const next = new Set(prev);
                        if (next.has(ch.id)) next.delete(ch.id);
                        else next.add(ch.id);
                        return next;
                      })
                    }
                    className="w-full flex items-start gap-2 px-1 py-1.5 text-start cursor-pointer"
                  >
                    <span className="mt-0.5 text-[var(--text-muted)] shrink-0">
                      {isCollapsed ? (
                        isRtl ? (
                          <ChevronLeft className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                    <span
                      dir={contentDir}
                      className="flex-1 min-w-0 text-[13px] font-bold text-[var(--text-main)] leading-snug"
                    >
                      {chIdx + 1}. {ch.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)] mt-0.5">
                      {doneInChapter}/{ch.topics.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <ul className="mt-0.5 space-y-0.5">
                      {ch.topics.map((tp) => {
                        const isSelected = !activeExam && selectedTopic?.id === tp.id;
                        const isDone = completedTopicIds.includes(tp.id);
                        const hasLecture =
                          (topicVideoCountMap.get(tp.id) ?? 0) > 0 ||
                          (topicAudioCountMap.get(tp.id) ?? 0) > 0;
                        return (
                          <li key={tp.id}>
                            <button
                              type="button"
                              aria-current={isSelected ? "true" : undefined}
                              onClick={() => selectTopicAndScroll(tp.id, true)}
                              className={`w-full text-start rounded-lg ps-7 pe-2 py-2 text-xs transition cursor-pointer flex items-center justify-between gap-2 ${
                                isSelected
                                  ? "bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold"
                                  : "text-[var(--text-main)] hover:bg-[var(--pill-soft)]"
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                {isDone ? (
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 shrink-0 text-emerald-600"
                                    aria-label={t.study.completed}
                                  />
                                ) : (
                                  <span className="w-3.5 h-3.5 shrink-0 rounded-full border border-[var(--border-soft)]" />
                                )}
                                <span dir={contentDir} className="truncate">
                                  {tp.title}
                                </span>
                              </span>
                              <span className="shrink-0 text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                                {hasLecture && (
                                  <PlayCircle
                                    className="w-3.5 h-3.5 text-[var(--gold)]"
                                    aria-label="يتوفر شرح"
                                  />
                                )}
                                {tp.pageStart ? `${t.common.pageAbbr} ${tp.pageStart}` : ""}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>

        {fullBookQuestionsPool.length > 0 && (
          <button
            type="button"
            onClick={openFullBookExam}
            className="w-full px-3 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
          >
            <Award className="w-4 h-4 text-[var(--gold)]" aria-hidden />
            <span>{t.study.fullBookExamBtn}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {showFallbackNotice && (
        <div className="rounded-xl px-3.5 py-2 text-xs font-medium bg-[var(--gold-soft)] text-[var(--gold-dark)] flex items-center gap-2">
          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>
            {t.study.fallbackNoticePrefix}{" "}
            <strong>{LOCALE_META[studyLanguage].nativeName}</strong>.
          </span>
        </div>
      )}

      {/* Mobile Sticky TOC Trigger & Quick Navigation Bar (< lg) */}
      <div className="lg:hidden sticky top-16 z-30">
        <div className="riwaq-card p-2.5 shadow-md flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMobileTocOpen(true)}
            className="flex-1 min-w-0 px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center justify-between gap-2 cursor-pointer"
            style={{ backgroundColor: "var(--navy)" }}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <List className="w-4 h-4 text-[#DFD0A8] shrink-0" />
              <span className="truncate">
                {t.study.tocTitle}
                {selectedTopicIndex >= 0
                  ? ` (${selectedTopicIndex + 1} / ${allTopics.length})`
                  : ""}
              </span>
            </span>
            <ChevronDown className="w-4 h-4 text-[#DFD0A8] shrink-0" />
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={selectedTopicIndex <= 0}
              onClick={() =>
                selectTopicAndScroll(
                  allTopics[selectedTopicIndex - 1]!.id,
                  true
                )
              }
              aria-label={t.study.prevTopic}
              className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              {isRtl ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              disabled={!hasNextTopic}
              onClick={goToNextTopic}
              aria-label={t.study.nextTopic}
              className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center disabled:opacity-35 cursor-pointer"
            >
              {isRtl ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Study Layout (Desktop TOC Side + Reader / Exam) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Persistent Sticky TOC */}
        <aside className="hidden lg:block lg:col-span-4 riwaq-card p-4 space-y-3 lg:sticky lg:top-22">
          <h2 className="px-1 text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
            <List className="w-4 h-4 text-[var(--gold)]" aria-hidden />
            <span>{t.study.tocTitle}</span>
          </h2>
          {studyOverview && (
            <details className="px-1 text-xs text-[var(--text-muted)]">
              <summary className="cursor-pointer select-none hover:text-[var(--text-main)]">
                نبذة عن الشرح
              </summary>
              <p className="mt-2 leading-relaxed">{studyOverview}</p>
            </details>
          )}
          {renderTocBody(false)}
        </aside>

        {/* Active Topic Explanation OR Interactive Exam */}
        <section ref={readerTopRef} className="lg:col-span-8 scroll-mt-32 lg:scroll-mt-24">
          {activeExam ? (
            <QuizRunner
              title={activeExam.title}
              subtitle={activeExam.subtitle}
              questionsPool={activeExam.questions}
              allowLimitPicker={activeExam.mode !== "topic"}
              contentLocale={studyLanguage}
              onBack={() => setActiveExam(null)}
              onFinished={(pct) => {
                if (activeExam.mode === "topic" && pct >= 60) {
                  markTopicCompleted(activeExam.topicId);
                }
              }}
            />
          ) : selectedTopic ? (
            <article className="riwaq-card p-4 sm:p-7 space-y-6">
              {/* Topic header: chapter, title, summary + one options menu */}
              <header className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    {selectedChapter && (
                      <div dir={contentDir} className="text-xs text-[var(--text-muted)] text-start">
                        {selectedChapter.title}
                      </div>
                    )}
                    <h2
                      dir={contentDir}
                      className="text-xl sm:text-2xl font-bold text-[var(--text-main)] text-start leading-snug"
                    >
                      {selectedTopic.title}
                    </h2>
                    {selectedTopic.reviewedBy !== undefined && (
                      <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                        <BadgeCheck className="w-3.5 h-3.5" aria-hidden />
                        <span>
                          {selectedTopic.reviewedBy
                            ? `${t.study.reviewedTopicBy} ${selectedTopic.reviewedBy}`
                            : t.study.reviewedTopic}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {completedTopicIds.includes(selectedTopic.id) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden />
                        <span className="hidden sm:inline">{t.study.completed}</span>
                      </span>
                    )}
                    <details className="relative">
                      <summary
                        aria-label="خيارات القراءة"
                        className="list-none [&::-webkit-details-marker]:hidden w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer hover:border-[var(--gold)]"
                      >
                        <MoreHorizontal className="w-4 h-4" aria-hidden />
                      </summary>
                      <div className="absolute end-0 top-11 z-20 w-56 riwaq-card p-2 shadow-lg space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                          <span className="text-[var(--text-muted)]">حجم الخط</span>
                          <div className="inline-flex items-center rounded-lg riwaq-pill p-0.5 font-bold">
                            <button
                              type="button"
                              disabled={fontSize === "sm"}
                              onClick={() => changeFontSize("down")}
                              aria-label={t.study.fontSmaller}
                              className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--pill-soft)] disabled:opacity-35 cursor-pointer"
                            >
                              A-
                            </button>
                            <button
                              type="button"
                              disabled={fontSize === "lg"}
                              onClick={() => changeFontSize("up")}
                              aria-label={t.study.fontLarger}
                              className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--pill-soft)] disabled:opacity-35 cursor-pointer"
                            >
                              A+
                            </button>
                          </div>
                        </div>
                        {selectedTopic.pageStart && (
                          <button
                            type="button"
                            onClick={() =>
                              onJumpToPdfPage(
                                selectedTopic.pageStart!,
                                selectedChapter?.volumeNumber
                              )
                            }
                            className="w-full text-start px-2 py-2 rounded-lg hover:bg-[var(--pill-soft)] inline-flex items-center gap-2 cursor-pointer text-[var(--text-main)]"
                          >
                            <FileText className="w-4 h-4 text-[var(--gold)]" aria-hidden />
                            <span>
                              {t.study.openInPdf} ({t.common.pageAbbr} {selectedTopic.pageStart}
                              {selectedTopic.pageEnd &&
                              selectedTopic.pageEnd !== selectedTopic.pageStart
                                ? `–${selectedTopic.pageEnd}`
                                : ""}
                              )
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleTopicCompleted(selectedTopic.id)}
                          className="w-full text-start px-2 py-2 rounded-lg hover:bg-[var(--pill-soft)] inline-flex items-center gap-2 cursor-pointer text-[var(--text-main)]"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden />
                          <span>
                            {completedTopicIds.includes(selectedTopic.id)
                              ? "إلغاء تحديد كمقروء"
                              : t.study.markAsRead}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                            openReport(selectedTopic.id, selectedTopic.title);
                          }}
                          className="w-full text-start px-2 py-2 rounded-lg hover:bg-[var(--pill-soft)] inline-flex items-center gap-2 cursor-pointer text-[var(--text-main)]"
                        >
                          <Flag className="w-4 h-4 text-red-600" aria-hidden />
                          <span>{t.study.reportError}</span>
                        </button>
                      </div>
                    </details>
                  </div>
                </div>

                {selectedTopic.summary && (
                  <p
                    dir={contentDir}
                    className="text-sm text-[var(--text-muted)] leading-relaxed text-start"
                  >
                    {selectedTopic.summary}
                  </p>
                )}
              </header>

              {/* One lecture block per topic (video and/or audio), collapsed by default */}
              {(activeVideo || activeAudio) && (() => {
                const showingVideo =
                  activeVideo && activeTeacher && (lectureKind === "video" || !activeAudio);
                const kindTeachers = showingVideo ? lessonTeachers : lessonAudioTeachers;
                const kindTeacher = showingVideo ? activeTeacher : activeAudioTeacher;
                const isChapterLevel = showingVideo
                  ? isChapterFallbackVideo
                  : isChapterFallbackAudio;
                return (
                  <section className="rounded-2xl border border-[var(--border-soft)] overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={lectureOpen}
                      onClick={() => setLectureOpen((o) => !o)}
                      className="w-full flex items-center justify-between gap-3 px-4 py-3 text-start cursor-pointer hover:bg-[var(--pill-soft)] transition"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                          style={{ backgroundColor: "var(--navy)" }}
                        >
                          {showingVideo ? (
                            <Video className="w-4 h-4 text-[#E3C582]" aria-hidden />
                          ) : (
                            <Headphones className="w-4 h-4 text-[#E3C582]" aria-hidden />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[var(--text-main)]">
                            {isChapterLevel ? "شرح الفصل" : "شرح الموضوع"}
                          </span>
                          {kindTeacher && (
                            <span className="block text-[11px] text-[var(--text-muted)] truncate">
                              {kindTeacher.name}
                            </span>
                          )}
                        </span>
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform ${
                          lectureOpen ? "rotate-180" : ""
                        }`}
                        aria-hidden
                      />
                    </button>

                    {lectureOpen && (
                      <div className="px-3 sm:px-4 pb-4 space-y-3 border-t border-[var(--border-soft)] pt-3">
                        {(activeVideo && activeAudio) || kindTeachers.length > 1 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {activeVideo && activeAudio && (
                              <div className="inline-flex p-0.5 rounded-lg riwaq-pill">
                                {(
                                  [
                                    { key: "video", label: "فيديو", icon: Video },
                                    { key: "audio", label: "صوت", icon: Headphones },
                                  ] as const
                                ).map((k) => (
                                  <button
                                    key={k.key}
                                    type="button"
                                    onClick={() => setLectureKind(k.key)}
                                    className={`px-3 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition ${
                                      (showingVideo ? "video" : "audio") === k.key
                                        ? "bg-[var(--surface)] text-[var(--text-main)] shadow-xs"
                                        : "text-[var(--text-muted)]"
                                    }`}
                                  >
                                    <k.icon className="w-3.5 h-3.5" aria-hidden />
                                    <span>{k.label}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                            {kindTeachers.length > 1 && kindTeacher && (
                              <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                                <span>الأستاذ:</span>
                                <select
                                  value={kindTeacher.id}
                                  onChange={(e) => {
                                    chooseTeacher(Number(e.target.value));
                                    setSelectedPartAudioId(null);
                                  }}
                                  className="riwaq-pill rounded-lg px-2 py-1 text-xs text-[var(--text-main)] cursor-pointer"
                                >
                                  {kindTeachers.map((tr) => (
                                    <option key={tr.id} value={tr.id}>
                                      {tr.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>
                        ) : null}

                        {(() => {
                          const parts = showingVideo ? activeTeacherParts : activeTeacherAudioParts;
                          const currentId = showingVideo ? activeVideo?.id : activeAudio?.id;
                          if (parts.length <= 1) return null;
                          return (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {parts.map((part, pIdx) => (
                                <button
                                  key={part.id}
                                  type="button"
                                  title={part.title}
                                  onClick={() =>
                                    showingVideo
                                      ? setSelectedPartVideoId(part.id)
                                      : setSelectedPartAudioId(part.id)
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                                    part.id === currentId
                                      ? "bg-[var(--navy)] text-white"
                                      : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                                  }`}
                                >
                                  الجزء {pIdx + 1}
                                  {(part.startSeconds > 0 || part.endSeconds !== null) && (
                                    <span className="ms-1 opacity-70 font-mono" dir="ltr">
                                      {formatSeconds(part.startSeconds)}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          );
                        })()}

                        {showingVideo && activeVideo && activeTeacher ? (
                          <RiwaqVideoPlayer
                            video={activeVideo}
                            teacherName={activeTeacher.name}
                            teacherTitle={activeTeacher.title}
                            bookTitle={bookTitle}
                            bookSlug={bookSlug}
                            topicTitle={selectedTopic.title}
                            siblingSegments={siblingSegments}
                            onSelectSegment={(seg) => {
                              if (seg.topicId && seg.topicId !== selectedTopic.id) {
                                selectTopicAndScroll(seg.topicId, false);
                              } else {
                                setSelectedPartVideoId(seg.videoId);
                              }
                            }}
                            hasNextTopic={hasNextTopic}
                            onNextTopic={goToNextTopic}
                          />
                        ) : activeAudio && activeAudioTeacher ? (
                          <RiwaqAudioPlayer
                            audio={activeAudio}
                            teacherName={activeAudioTeacher.name}
                            teacherTitle={activeAudioTeacher.title}
                            bookTitle={bookTitle}
                            bookSlug={bookSlug}
                            topicTitle={selectedTopic.title}
                            siblingSegments={siblingAudioSegments}
                            onSelectSegment={(seg) => {
                              if (seg.topicId && seg.topicId !== selectedTopic.id) {
                                selectTopicAndScroll(seg.topicId, false);
                              } else {
                                setSelectedPartAudioId(seg.audioId);
                              }
                            }}
                            hasNextTopic={hasNextTopic}
                            onNextTopic={goToNextTopic}
                          />
                        ) : null}
                      </div>
                    )}
                  </section>
                );
              })()}

              {selectedTopic.content && selectedTopic.content.segments.length > 0 ? (
                <StudyContentView content={selectedTopic.content} dir={contentDir} fontScaleClass={fontScaleClass} />
              ) : (
              <>
              {/* Classical original text */}
              {selectedTopic.originalText && (
                <blockquote
                  dir={contentDir}
                  className="rounded-xl px-4 sm:px-5 py-3 border-s-4 space-y-1 text-start"
                  style={{ backgroundColor: "var(--gold-soft)", borderColor: "var(--gold)" }}
                >
                  <div className="text-[11px] font-semibold text-[var(--gold-dark)]">
                    {t.study.originalTextLabel}
                  </div>
                  <p className="font-classical text-lg sm:text-xl leading-loose text-[var(--text-main)]">
                    «{selectedTopic.originalText}»
                  </p>
                </blockquote>
              )}

              {/* Explanation (empty for index-only books) */}
              {selectedTopic.explanation.trim() && (
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-[var(--gold-dark)]">
                  {t.study.explanationTitle}
                </h3>
                <div className={fontScaleClass}>
                  <MarkdownContent content={selectedTopic.explanation} dir={contentDir} />
                </div>
              </section>
              )}

              {/* Index-only topic: no commentary yet, point to the pages */}
              {!selectedTopic.explanation.trim() && !selectedTopic.originalText && (
                <section
                  className="rounded-xl px-4 py-4 space-y-3 text-start"
                  style={{ backgroundColor: "var(--gold-soft)" }}
                >
                  <p className="text-sm text-[var(--text-main)] leading-relaxed">
                    {t.study.indexOnlyNote}
                  </p>
                  {selectedTopic.pageStart && (
                    <button
                      type="button"
                      onClick={() =>
                        onJumpToPdfPage(selectedTopic.pageStart!, selectedChapter?.volumeNumber)
                      }
                      className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer hover:opacity-95"
                      style={{ backgroundColor: "var(--gold)" }}
                    >
                      <FileText className="w-4 h-4" aria-hidden />
                      <span>
                        {t.study.readTopicInBook} ({t.common.pageAbbr} {selectedTopic.pageStart}
                        {selectedTopic.pageEnd && selectedTopic.pageEnd !== selectedTopic.pageStart
                          ? `–${selectedTopic.pageEnd}`
                          : ""}
                        )
                      </span>
                    </button>
                  )}
                </section>
              )}

              {/* Key points */}
              {selectedTopic.keyPoints && selectedTopic.keyPoints.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[var(--gold-dark)] flex items-center gap-1.5">
                    <ListChecks className="w-4 h-4" aria-hidden />
                    <span>{t.study.keyPointsTitle}</span>
                  </h3>
                  <ul dir={contentDir} className="space-y-1.5 text-start">
                    {selectedTopic.keyPoints.map((kp, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-sm text-[var(--text-main)] leading-relaxed"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full mt-2.5 shrink-0"
                          style={{ backgroundColor: "var(--gold)" }}
                        />
                        <span>{kp}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Terms (collapsed) */}
              {selectedTopic.terms && selectedTopic.terms.length > 0 && (
                <details className="group rounded-xl border border-[var(--border-soft)]">
                  <summary className="list-none [&::-webkit-details-marker]:hidden px-4 py-3 cursor-pointer flex items-center justify-between gap-2 text-xs font-bold text-[var(--gold-dark)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" aria-hidden />
                      <span>
                        {t.study.termsTitle} ({selectedTopic.terms.length})
                      </span>
                    </span>
                    <ChevronDown
                      className="w-4 h-4 text-[var(--text-muted)] transition-transform group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <dl
                    dir={contentDir}
                    className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-start"
                  >
                    {selectedTopic.terms.map((termObj, i) => (
                      <div key={i} className="space-y-0.5">
                        <dt className="font-bold text-sm text-[var(--text-main)]">{termObj.term}</dt>
                        <dd className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {termObj.definition}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
              {selectedTopic.content && <BookQuestions items={selectedTopic.content.book_questions} dir={contentDir} />}
              </>
              )}

              {/* Footer: exams + prev / next */}
              <footer className="pt-4 border-t border-[var(--border-soft)] space-y-3">
                {(selectedTopic.questions.length > 0 || chapterQuestionCount > 0) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedTopic.questions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openTopicExam(selectedTopic)}
                        className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer hover:opacity-95"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        <ClipboardCheck className="w-4 h-4" aria-hidden />
                        <span>
                          {t.study.topicExamBtn} ({selectedTopic.questions.length})
                        </span>
                      </button>
                    )}
                    {selectedChapter && chapterQuestionCount > 0 && (
                      <button
                        type="button"
                        onClick={() => openChapterExam(selectedChapter)}
                        className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)] inline-flex items-center gap-2 cursor-pointer"
                      >
                        <ClipboardCheck className="w-4 h-4 text-[var(--gold)]" aria-hidden />
                        <span>
                          {t.study.chapterExamBtn} ({chapterQuestionCount})
                        </span>
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={selectedTopicIndex <= 0}
                    onClick={() =>
                      selectTopicAndScroll(allTopics[selectedTopicIndex - 1]!.id, true)
                    }
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold riwaq-pill disabled:opacity-40 cursor-pointer text-start"
                  >
                    {isRtl ? `→ ${t.study.prevTopic}` : `← ${t.study.prevTopic}`}
                  </button>
                  <button
                    type="button"
                    disabled={!hasNextTopic}
                    onClick={goToNextTopic}
                    className="px-4 py-2.5 rounded-xl text-xs font-semibold text-white disabled:opacity-40 cursor-pointer text-end"
                    style={{ backgroundColor: "var(--navy)" }}
                  >
                    {isRtl ? `${t.study.nextTopic} ←` : `${t.study.nextTopic} →`}
                  </button>
                </div>

                {selectedTopic.explanation.trim() && (
                <p className="text-center text-[11px] text-[var(--text-muted)]">
                  {t.study.reportErrorHint}{" "}
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => openReport(selectedTopic.id, selectedTopic.title)}
                    className="font-semibold text-[var(--gold-dark)] hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <Flag className="w-3 h-3" aria-hidden />
                    {t.study.reportError}
                  </button>
                </p>
                )}
              </footer>
            </article>
          ) : null}
        </section>
      </div>

      {report && (
        <ReportErrorDialog
          key={report.topicId}
          topicId={report.topicId}
          topicTitle={report.title}
          initialQuote={report.quote}
          onClose={() => setReport(null)}
        />
      )}

      {/* Mobile Bottom Sheet Drawer for Book Index */}
      {mobileTocOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end justify-center">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileTocOpen(false)}
          />
          <div className="relative z-10 w-full max-w-lg rounded-t-3xl bg-[var(--surface)] border-t border-[var(--border-soft)] p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl">
            <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20 mx-auto" />
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-[var(--text-main)]">
                  {t.study.tocTitle}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {chapters.length} {t.study.chaptersWord} • {allTopics.length}{" "}
                  {t.study.topicsWord}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileTocOpen(false)}
                aria-label={t.common.close}
                className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderTocBody(true)}
          </div>
        </div>
      )}
    </div>
  );
}
