"use client";

import { useEffect, useMemo, useState } from "react";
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
  ListChecks,
  Sparkles,
} from "lucide-react";
import { MarkdownContent } from "./markdown-content";
import { QuizRunner, type StudyQuizQuestion } from "./quiz-runner";
import { useI18n } from "./i18n-provider";
import { getLocaleDir, LOCALE_META, type Locale } from "@/lib/i18n";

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

export function StudyModePanel({
  bookId,
  bookTitle,
  studyOverview,
  chapters,
  bookExamQuestions,
  studyLanguage = "ar",
  onJumpToPdfPage,
}: {
  bookId: number;
  bookTitle: string;
  studyOverview: string | null;
  chapters: StudyChapterView[];
  bookExamQuestions: StudyQuizQuestion[];
  studyLanguage?: Locale;
  onJumpToPdfPage: (page: number, volumeNumber?: number | null) => void;
}) {
  const { locale, isRtl, t } = useI18n();
  const contentDir = getLocaleDir(studyLanguage);
  const showFallbackNotice =
    chapters.length > 0 && studyLanguage !== locale;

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

  const storageKey = `riwaq-study-progress-${bookId}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCompletedTopicIds(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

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
    () => allTopics.find((t) => t.id === selectedTopicId) ?? allTopics[0] ?? null,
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
    ? allTopics.findIndex((t) => t.id === selectedTopic.id)
    : -1;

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
    setActiveExam({
      mode: "topic",
      topicId: tp.id,
      title: `${t.study.topicExamTitlePrefix} ${tp.title}`,
      subtitle: `${tp.questions.length} ${t.study.topicExamSubtitleSuffix}`,
      questions: tp.questions,
    });
  }

  function openChapterExam(ch: StudyChapterView) {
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
  }

  function openFullBookExam() {
    setActiveExam({
      mode: "book",
      title: `${t.study.bookExamTitlePrefix} ${bookTitle}`,
      subtitle: `${t.study.bookExamSubtitlePrefix} (${fullBookQuestionsPool.length} ${t.study.availableSuffix})`,
      questions: fullBookQuestionsPool,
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

  return (
    <div className="space-y-5">
      {/* Study Mode Top Progress & Comprehensive Book Exam Banner */}
      <div className="riwaq-card p-5 space-y-4">
        {showFallbackNotice && (
          <div className="rounded-2xl px-3.5 py-2 text-xs font-medium bg-[var(--gold-soft)] text-[var(--gold-dark)] flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span>
              {t.study.fallbackNoticePrefix}{" "}
              <strong>{LOCALE_META[studyLanguage].nativeName}</strong>.
            </span>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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
              className="px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold text-white inline-flex items-center gap-2 cursor-pointer shrink-0 hover:opacity-95 transition self-start md:self-center"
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

      {/* Main 2-Column Study Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Interactive Index (TOC) */}
        <aside className="lg:col-span-4 riwaq-card p-4 space-y-3 lg:sticky lg:top-22">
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

          <div className="space-y-2.5 max-h-[70vh] overflow-y-auto pe-1">
            {chapters.map((ch, chIdx) => {
              const isCollapsed = collapsedChapters.has(ch.id);
              const chQuestionCount =
                ch.examQuestions.length +
                ch.topics.reduce((acc, tp) => acc + tp.questions.length, 0);

              return (
                <div key={ch.id} className="riwaq-pill rounded-2xl p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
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
                      className="flex items-start gap-2 text-start flex-1 cursor-pointer"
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
                      <div dir={contentDir} className="text-start flex-1">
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
                  </div>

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
                            onClick={() => {
                              setSelectedTopicId(tp.id);
                              setActiveExam(null);
                            }}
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
                              className={`shrink-0 text-xs ${
                                isSelected ? "text-white/85" : "text-[var(--text-muted)]"
                              }`}
                            >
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
            })}
          </div>
        </aside>

        {/* Active Topic Explanation OR Interactive Exam */}
        <section className="lg:col-span-8">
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
            <div className="riwaq-card p-5 sm:p-7 space-y-6">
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
                <div className="riwaq-pill rounded-3xl p-5 sm:p-6">
                  <MarkdownContent
                    content={selectedTopic.explanation}
                    dir={contentDir}
                  />
                </div>
              </div>

              {/* Key Points */}
              {selectedTopic.keyPoints && selectedTopic.keyPoints.length > 0 && (
                <div className="riwaq-pill rounded-3xl p-5 space-y-3">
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
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedTopicIndex <= 0}
                    onClick={() =>
                      setSelectedTopicId(allTopics[selectedTopicIndex - 1]?.id ?? null)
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
                      setSelectedTopicId(allTopics[selectedTopicIndex + 1]?.id ?? null);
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
                    className="px-5 py-3 rounded-2xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-95 shadow-sm"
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
    </div>
  );
}
