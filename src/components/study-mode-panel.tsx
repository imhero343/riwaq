"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Globe,
  GraduationCap,
  Headphones,
  List,
  ListChecks,
  PlayCircle,
  Search,
  Sparkles,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import { MarkdownContent } from "./markdown-content";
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
  const [showVideoBox, setShowVideoBox] = useState(true);
  const [selectedPartAudioId, setSelectedPartAudioId] = useState<number | null>(
    null
  );
  const [showAudioBox, setShowAudioBox] = useState(true);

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

  const fontScaleClass =
    fontSize === "lg"
      ? "text-[16.5px] sm:text-[17px] leading-9"
      : fontSize === "sm"
      ? "text-[13.5px] sm:text-sm leading-7"
      : "text-sm sm:text-[15px] leading-8";

  function renderTocBody(isMobileSheet: boolean) {
    return (
      <div className="space-y-3">
        {/* Quick TOC Filter */}
        {allTopics.length > 6 && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--gold)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={tocQuery}
              onChange={(e) => setTocQuery(e.target.value)}
              placeholder={t.study.searchTocPlaceholder}
              className="w-full min-w-0 riwaq-pill-soft rounded-xl ps-8 pe-3 py-2 text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)]"
            />
          </div>
        )}

        <div
          className={`space-y-2.5 overflow-y-auto pe-1 ${
            isMobileSheet ? "max-h-[64vh]" : "max-h-[68vh]"
          }`}
        >
          {filteredChapters.length === 0 ? (
            <div className="text-center py-6 text-xs text-[var(--text-muted)]">
              {t.study.noTocMatch}
            </div>
          ) : (
            filteredChapters.map((ch, chIdx) => {
              const isCollapsed = !tocQuery.trim() && collapsedChapters.has(ch.id);
              const chQuestionCount =
                ch.examQuestions.length +
                ch.topics.reduce((acc, tp) => acc + tp.questions.length, 0);

              return (
                <div key={ch.id} className="riwaq-pill rounded-2xl p-3 space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedChapters((prev) => {
                        const next = new Set(prev);
                        if (next.has(ch.id)) next.delete(ch.id);
                        else next.add(ch.id);
                        return next;
                      })
                    }
                    className="w-full flex items-start gap-2 text-start cursor-pointer"
                  >
                    <span className="mt-0.5 text-[var(--gold-dark)] shrink-0">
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
                    <div dir={contentDir} className="text-start flex-1 min-w-0">
                      <div className="text-xs font-bold text-[var(--text-main)] leading-snug">
                        {chIdx + 1}. {ch.title}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">
                        {ch.topics.length} {t.study.topicsShort}
                        {ch.pageStart
                          ? ` • ${t.common.pageAbbr} ${ch.pageStart}`
                          : ""}
                      </div>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-1.5 pt-1">
                      {ch.topics.map((tp) => {
                        const isSelected =
                          !activeExam && selectedTopic?.id === tp.id;
                        const isDone = completedTopicIds.includes(tp.id);
                        return (
                          <button
                            key={tp.id}
                            type="button"
                            onClick={() =>
                              selectTopicAndScroll(tp.id, true)
                            }
                            className={`w-full text-start rounded-xl px-3 py-2.5 text-xs transition cursor-pointer flex items-center justify-between gap-2 border ${
                              isSelected
                                ? "bg-[var(--gold)] text-white border-[var(--gold)] font-semibold"
                                : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {isDone ? (
                                <CheckCircle2
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSelected ? "text-white" : "text-emerald-600"
                                  }`}
                                />
                              ) : (
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: isSelected
                                      ? "#FFFFFF"
                                      : "var(--gold-dot)",
                                  }}
                                />
                              )}
                              <span dir={contentDir} className="truncate">
                                {tp.title}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 text-xs inline-flex items-center gap-1 ${
                                isSelected
                                  ? "text-white/90"
                                  : "text-[var(--text-muted)]"
                              }`}
                            >
                              {(topicVideoCountMap.get(tp.id) ?? 0) > 0 && (
                                <PlayCircle
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSelected
                                      ? "text-white"
                                      : "text-[var(--gold)]"
                                  }`}
                                  aria-label="يتوفر شرح مرئي"
                                />
                              )}
                              {(topicAudioCountMap.get(tp.id) ?? 0) > 0 && (
                                <Headphones
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSelected
                                      ? "text-white"
                                      : "text-[var(--gold)]"
                                  }`}
                                  aria-label="يتوفر شرح صوتي"
                                />
                              )}
                              {tp.pageStart
                                ? `${t.common.pageAbbr} ${tp.pageStart}`
                                : ""}
                            </span>
                          </button>
                        );
                      })}

                      {chQuestionCount > 0 && (
                        <button
                          type="button"
                          onClick={() => openChapterExam(ch)}
                          className="w-full mt-1 rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition border border-dashed border-[var(--gold)] text-[var(--gold-dark)] hover:bg-[var(--gold)] hover:text-white"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>
                            {t.study.chapterExamBtn} ({chQuestionCount}{" "}
                            {t.study.questionsPlural})
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Study Mode Top Progress & Comprehensive Book Exam Banner */}
      <div className="riwaq-card p-4 sm:p-5 space-y-3.5">
        {showFallbackNotice && (
          <div className="rounded-2xl px-3.5 py-2 text-xs font-medium bg-[var(--gold-soft)] text-[var(--gold-dark)] flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>
              {t.study.fallbackNoticePrefix}{" "}
              <strong>{LOCALE_META[studyLanguage].nativeName}</strong>.
            </span>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="px-3 py-1 rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {chapters.length} {t.study.chaptersWord} • {allTopics.length}{" "}
                {t.study.topicsWord}
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                {t.study.questionBankLabel} {fullBookQuestionsPool.length}{" "}
                {t.study.questionsAccusative}
              </span>
            </div>
            {studyOverview && (
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed max-w-3xl">
                {studyOverview}
              </p>
            )}
          </div>

          {fullBookQuestionsPool.length > 0 && (
            <button
              type="button"
              onClick={openFullBookExam}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-3 rounded-2xl text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 hover:opacity-95 transition"
              style={{ backgroundColor: "var(--navy)" }}
            >
              <Award className="w-4 h-4 text-[#DFD0A8]" />
              <span>{t.study.fullBookExamBtn}</span>
            </button>
          )}
        </div>

        {/* Local Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">
              {t.study.progressLabel} ({completedTopicIds.length} {t.study.ofWord}{" "}
              {allTopics.length} {t.study.topicsWord})
            </span>
            <span className="font-bold text-[var(--gold-dark)]">{progressPct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%`, backgroundColor: "var(--gold)" }}
            />
          </div>
        </div>
      </div>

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
              disabled={
                selectedTopicIndex < 0 ||
                selectedTopicIndex >= allTopics.length - 1
              }
              onClick={() => {
                if (selectedTopic) markTopicCompleted(selectedTopic.id);
                selectTopicAndScroll(
                  allTopics[selectedTopicIndex + 1]!.id,
                  true
                );
              }}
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
          <div className="flex items-center justify-between gap-2 px-1">
            <span
              className="riwaq-pill px-4 py-1.5 rounded-2xl text-xs font-bold shrink-0"
              style={{ color: "var(--gold-dark)" }}
            >
              {t.study.tocTitle}
            </span>
            <span className="text-xs text-[var(--text-muted)] truncate">
              {t.study.tocHint}
            </span>
          </div>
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
            <div className="riwaq-card p-4 sm:p-7 space-y-5 sm:space-y-6">
              {/* Topic Header */}
              <div className="space-y-3 pb-4 border-b border-[var(--border-soft)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedChapter && (
                      <span
                        className="px-3 py-1 rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: "var(--gold)" }}
                      >
                        {selectedChapter.title}
                      </span>
                    )}
                    {selectedTopic.pageStart && (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToPdfPage(
                            selectedTopic.pageStart!,
                            selectedChapter?.volumeNumber
                          )
                        }
                        className="px-3 py-1 rounded-full text-xs font-medium riwaq-pill hover:border-[var(--gold)] transition inline-flex items-center gap-1.5 cursor-pointer text-[var(--gold-dark)]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>
                          {t.study.openInPdf} ({t.common.pageAbbr}{" "}
                          {selectedTopic.pageStart}
                          {selectedTopic.pageEnd &&
                          selectedTopic.pageEnd !== selectedTopic.pageStart
                            ? `–${selectedTopic.pageEnd}`
                            : ""}
                          )
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Reading Font Size Controls */}
                    <div className="inline-flex items-center rounded-full riwaq-pill p-0.5 text-xs font-bold">
                      <button
                        type="button"
                        disabled={fontSize === "sm"}
                        onClick={() => changeFontSize("down")}
                        title={t.study.fontSmaller}
                        aria-label={t.study.fontSmaller}
                        className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--pill-soft)] disabled:opacity-35 cursor-pointer"
                      >
                        A-
                      </button>
                      <button
                        type="button"
                        disabled={fontSize === "lg"}
                        onClick={() => changeFontSize("up")}
                        title={t.study.fontLarger}
                        aria-label={t.study.fontLarger}
                        className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[var(--pill-soft)] disabled:opacity-35 cursor-pointer"
                      >
                        A+
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleTopicCompleted(selectedTopic.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        completedTopicIds.includes(selectedTopic.id)
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                          : "riwaq-pill text-[var(--text-muted)] hover:border-[var(--gold)]"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {completedTopicIds.includes(selectedTopic.id)
                          ? t.study.completed
                          : t.study.markAsRead}
                      </span>
                    </button>
                  </div>
                </div>

                <h2
                  dir={contentDir}
                  className="text-xl sm:text-2xl font-bold text-[var(--text-main)] text-start"
                >
                  {selectedTopic.title}
                </h2>

                {selectedTopic.summary && (
                  <p
                    dir={contentDir}
                    className="text-sm text-[var(--text-muted)] leading-relaxed text-start"
                  >
                    {selectedTopic.summary}
                  </p>
                )}
              </div>

              {/* Teaching Video Explanation Section (Multi-Teacher Switcher + Split Video Segments + Custom Riwaq Player) */}
              {activeVideo && activeTeacher && (
                <div className="rounded-2xl sm:rounded-3xl border border-[var(--border-soft)] bg-[var(--surface-soft,var(--pill-soft))] p-3.5 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: "var(--navy)" }}
                      >
                        <Video className="w-3.5 h-3.5 text-[#E3C582]" />
                        <span>
                          {isChapterFallbackVideo
                            ? "شرح مرئي للفصل"
                            : "الشرح المرئي للموضوع"}
                        </span>
                      </span>
                      {lessonTeachers.length > 1 && (
                        <span className="text-[11px] font-semibold text-[var(--gold-dark)]">
                          يتوفر {lessonTeachers.length} أساتذة لهذا الجزء — اختر الأستاذ:
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowVideoBox((s) => !s)}
                      className="px-3 py-1 rounded-full text-[11px] font-semibold riwaq-pill text-[var(--text-muted)] hover:border-[var(--gold)] cursor-pointer transition"
                    >
                      {showVideoBox ? "إخفاء المشغّل" : "إظهار المشغّل"}
                    </button>
                  </div>

                  {/* Multi-Teacher Switcher right inside the lesson/topic */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {lessonTeachers.map((tr) => {
                      const isActive = tr.id === activeTeacher.id;
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => chooseTeacher(tr.id)}
                          className={`px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 border ${
                            isActive
                              ? "bg-[var(--gold)] text-white border-[var(--gold)] shadow-xs"
                              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{tr.name}</span>
                          {tr.title && (
                            <span
                              className={`text-[10px] hidden sm:inline ${
                                isActive ? "text-white/85" : "text-[var(--text-muted)]"
                              }`}
                            >
                              ({tr.title})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Multiple Parts Switcher if the same teacher has >1 video part for this topic */}
                  {activeTeacherParts.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        مقاطع الشرح:
                      </span>
                      {activeTeacherParts.map((part, pIdx) => {
                        const isPartActive = part.id === activeVideo.id;
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => setSelectedPartVideoId(part.id)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer border inline-flex items-center gap-1 ${
                              isPartActive
                                ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                                : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                            }`}
                          >
                            <span>
                              {pIdx + 1}. {part.title}
                            </span>
                            {(part.startSeconds > 0 || part.endSeconds !== null) && (
                              <span className="text-[10px] opacity-75 font-mono" dir="ltr">
                                ({formatSeconds(part.startSeconds)}
                                {part.endSeconds !== null
                                  ? `–${formatSeconds(part.endSeconds)}`
                                  : ""}
                                )
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {showVideoBox && (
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
                      hasNextTopic={
                        selectedTopicIndex >= 0 &&
                        selectedTopicIndex < allTopics.length - 1
                      }
                      onNextTopic={() => {
                        if (
                          selectedTopicIndex >= 0 &&
                          selectedTopicIndex < allTopics.length - 1
                        ) {
                          markTopicCompleted(selectedTopic.id);
                          selectTopicAndScroll(
                            allTopics[selectedTopicIndex + 1]!.id,
                            true
                          );
                        }
                      }}
                    />
                  )}
                </div>
              )}

              {/* In-Topic Uploaded Audio Lectures (Multi-Teacher + Multi-Topic Split) */}
              {activeAudio && activeAudioTeacher && (
                <div className="rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border border-[var(--gold)]/35 bg-[var(--gold-soft)]/35 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: "var(--navy)" }}
                      >
                        <Headphones className="w-3.5 h-3.5 text-[#E3C582]" />
                        <span>
                          {isChapterFallbackAudio
                            ? "الشرح الصوتي للفصل"
                            : "الشرح الصوتي للموضوع"}
                        </span>
                      </span>
                      {lessonAudioTeachers.length > 1 && (
                        <span className="text-[11px] font-semibold text-[var(--gold-dark)]">
                          يتوفر ({lessonAudioTeachers.length}) أساتذة لهذا الموضوع — اختر الأستاذ:
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAudioBox((s) => !s)}
                      className="px-3 py-1 rounded-full text-[11px] font-semibold riwaq-pill text-[var(--text-muted)] hover:border-[var(--gold)] cursor-pointer transition"
                    >
                      {showAudioBox ? "إخفاء مشغّل الصوت" : "إظهار مشغّل الصوت"}
                    </button>
                  </div>

                  {/* Multi-Teacher Audio Switcher */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {lessonAudioTeachers.map((tr) => {
                      const isActive = tr.id === activeAudioTeacher.id;
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          onClick={() => {
                            chooseTeacher(tr.id);
                            setSelectedPartAudioId(null);
                          }}
                          className={`px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 border ${
                            isActive
                              ? "bg-[var(--gold)] text-white border-[var(--gold)] shadow-xs"
                              : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                          }`}
                        >
                          <UserCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>{tr.name}</span>
                          {tr.title && (
                            <span
                              className={`text-[10px] hidden sm:inline ${
                                isActive ? "text-white/85" : "text-[var(--text-muted)]"
                              }`}
                            >
                              ({tr.title})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Multiple Audio Parts Switcher */}
                  {activeTeacherAudioParts.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                        المقاطع الصوتية:
                      </span>
                      {activeTeacherAudioParts.map((part, pIdx) => {
                        const isPartActive = part.id === activeAudio.id;
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => setSelectedPartAudioId(part.id)}
                            className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold transition cursor-pointer border inline-flex items-center gap-1 ${
                              isPartActive
                                ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                                : "riwaq-pill text-[var(--text-main)] hover:border-[var(--gold)]"
                            }`}
                          >
                            <span>
                              {pIdx + 1}. {part.title}
                            </span>
                            {(part.startSeconds > 0 || part.endSeconds !== null) && (
                              <span className="text-[10px] opacity-75 font-mono" dir="ltr">
                                ({formatSeconds(part.startSeconds)}
                                {part.endSeconds !== null
                                  ? `–${formatSeconds(part.endSeconds)}`
                                  : ""}
                                )
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {showAudioBox && (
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
                      hasNextTopic={
                        selectedTopicIndex >= 0 &&
                        selectedTopicIndex < allTopics.length - 1
                      }
                      onNextTopic={() => {
                        if (
                          selectedTopicIndex >= 0 &&
                          selectedTopicIndex < allTopics.length - 1
                        ) {
                          markTopicCompleted(selectedTopic.id);
                          selectTopicAndScroll(
                            allTopics[selectedTopicIndex + 1]!.id,
                            true
                          );
                        }
                      }}
                    />
                  )}
                </div>
              )}

              {/* Classical Original Text Excerpt */}
              {selectedTopic.originalText && (
                <div
                  dir={contentDir}
                  className="rounded-2xl p-4 sm:p-5 border-s-4 space-y-1.5 text-start"
                  style={{
                    backgroundColor: "var(--gold-soft)",
                    borderColor: "var(--gold)",
                  }}
                >
                  <div className="text-xs font-bold text-[var(--gold-dark)]">
                    {t.study.originalTextLabel}
                  </div>
                  <p className="font-classical text-lg sm:text-xl leading-loose text-[var(--text-main)]">
                    «{selectedTopic.originalText}»
                  </p>
                </div>
              )}

              {/* Detailed Explanation */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--gold-dark)]">
                  <BookOpen className="w-4 h-4" />
                  <span>{t.study.explanationTitle}</span>
                </div>
                <div className={`riwaq-pill rounded-3xl p-4 sm:p-6 ${fontScaleClass}`}>
                  <MarkdownContent
                    content={selectedTopic.explanation}
                    dir={contentDir}
                  />
                </div>
              </div>

              {/* Key Points */}
              {selectedTopic.keyPoints && selectedTopic.keyPoints.length > 0 && (
                <div className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--gold-dark)]">
                    <ListChecks className="w-4 h-4" />
                    <span>{t.study.keyPointsTitle}</span>
                  </div>
                  <ul dir={contentDir} className="space-y-2 text-start">
                    {selectedTopic.keyPoints.map((kp, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 text-sm text-[var(--text-main)] leading-relaxed"
                      >
                        <span
                          className="w-2 h-2 rounded-full mt-2 shrink-0"
                          style={{ backgroundColor: "var(--gold)" }}
                        />
                        <span>{kp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Terms Glossary */}
              {selectedTopic.terms && selectedTopic.terms.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--gold-dark)]">
                    <Sparkles className="w-4 h-4" />
                    <span>{t.study.termsTitle}</span>
                  </div>
                  <div
                    dir={contentDir}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-start"
                  >
                    {selectedTopic.terms.map((termObj, i) => (
                      <div key={i} className="riwaq-pill rounded-2xl p-4 space-y-1">
                        <div className="font-bold text-sm text-[var(--gold-dark)]">
                          {termObj.term}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {termObj.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Topic Exam CTA + Prev/Next Topic Navigation */}
              <div className="pt-4 border-t border-[var(--border-soft)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="grid grid-cols-2 sm:flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedTopicIndex <= 0}
                    onClick={() =>
                      selectTopicAndScroll(
                        allTopics[selectedTopicIndex - 1]!.id,
                        true
                      )
                    }
                    className="px-4 py-2.5 rounded-2xl text-xs font-semibold riwaq-pill disabled:opacity-40 cursor-pointer"
                  >
                    {isRtl ? `→ ${t.study.prevTopic}` : `← ${t.study.prevTopic}`}
                  </button>
                  <button
                    type="button"
                    disabled={
                      selectedTopicIndex < 0 ||
                      selectedTopicIndex >= allTopics.length - 1
                    }
                    onClick={() => {
                      markTopicCompleted(selectedTopic.id);
                      selectTopicAndScroll(
                        allTopics[selectedTopicIndex + 1]!.id,
                        true
                      );
                    }}
                    className="px-4 py-2.5 rounded-2xl text-xs font-semibold riwaq-pill disabled:opacity-40 cursor-pointer"
                  >
                    {isRtl ? `${t.study.nextTopic} ←` : `${t.study.nextTopic} →`}
                  </button>
                </div>

                {selectedTopic.questions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openTopicExam(selectedTopic)}
                    className="w-full sm:w-auto px-5 py-3 rounded-2xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-95 shadow-sm"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    <ClipboardCheck className="w-4 h-4" />
                    <span>
                      {t.study.topicExamBtn} ({selectedTopic.questions.length}{" "}
                      {t.study.questionsPlural})
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </section>
      </div>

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
