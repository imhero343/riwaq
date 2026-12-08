"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  FileText,
  GraduationCap,
  ListChecks,
  Sparkles,
} from "lucide-react";
import { MarkdownContent } from "./markdown-content";
import { QuizRunner, type StudyQuizQuestion } from "./quiz-runner";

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
  onJumpToPdfPage,
}: {
  bookId: number;
  bookTitle: string;
  studyOverview: string | null;
  chapters: StudyChapterView[];
  bookExamQuestions: StudyQuizQuestion[];
  onJumpToPdfPage: (page: number, volumeNumber?: number | null) => void;
}) {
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

  // Pool of ALL questions across the entire book for Full Book Exam
  const fullBookQuestionsPool = useMemo(() => {
    const list: StudyQuizQuestion[] = [
      ...bookExamQuestions.map((q) => ({ ...q, sourceLabel: "سؤال شامل للكتاب" })),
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
  }, [chapters, bookExamQuestions]);

  function openTopicExam(tp: StudyTopicView) {
    setActiveExam({
      mode: "topic",
      topicId: tp.id,
      title: `امتحان موضوع: ${tp.title}`,
      subtitle: `${tp.questions.length} أسئلة تفاعلية مع التصحيح الفوري والتعليل`,
      questions: tp.questions,
    });
  }

  function openChapterExam(ch: StudyChapterView) {
    const pool: StudyQuizQuestion[] = [
      ...ch.examQuestions.map((q) => ({ ...q, sourceLabel: "سؤال شامل للفصل" })),
      ...ch.topics.flatMap((t) =>
        t.questions.map((q) => ({ ...q, sourceLabel: t.title }))
      ),
    ];
    setActiveExam({
      mode: "chapter",
      chapterId: ch.id,
      title: `امتحان شامل للفصل: ${ch.title}`,
      subtitle: `يغطي جميع مواضيع الفصل (${pool.length} سؤالاً متوفراً)`,
      questions: pool,
    });
  }

  function openFullBookExam() {
    setActiveExam({
      mode: "book",
      title: `الامتحان الشامل لكتاب: ${bookTitle}`,
      subtitle: `امتحان متكامل يجمع أسئلة جميع الفصول والمواضيع (${fullBookQuestionsPool.length} سؤالاً متوفراً)`,
      questions: fullBookQuestionsPool,
    });
  }

  if (chapters.length === 0) {
    return (
      <div className="riwaq-card p-10 text-center space-y-3">
        <GraduationCap className="w-11 h-11 mx-auto text-[var(--gold)] opacity-70" />
        <div className="font-bold text-base text-[var(--text-main)]">
          لم يُضف محتوى «وضع الدراسة» لهذا الكتاب بعد
        </div>
        <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
          يمكن للمشرف استيراد الفهرست والشروحات والأسئلة بضغطة زر عبر ملف JSON من صفحة
          تعديل الكتاب في لوحة التحكم.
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
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span
                className="px-3 py-1 rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {chapters.length} فصول • {allTopics.length} موضوعاً
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                بنك الأسئلة: {fullBookQuestionsPool.length} سؤالاً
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
              <span>امتحان شامل للكتاب كله</span>
            </button>
          )}
        </div>

        {/* Local Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--text-muted)]">
              تقدمك في الدراسة ({completedTopicIds.length} من {allTopics.length} موضوعاً)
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

      {/* Main 2-Column Study Layout: TOC on Right + Reader / Exam on Left */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right Column: Interactive Index (الفهرست) */}
        <aside className="lg:col-span-4 riwaq-card p-4 space-y-3 lg:sticky lg:top-22">
          <div className="flex items-center justify-between px-1">
            <span
              className="riwaq-pill px-4 py-1.5 rounded-2xl text-xs font-bold"
              style={{ color: "var(--gold-dark)" }}
            >
              فهرست الكتاب
            </span>
            <span className="text-xs text-[var(--text-muted)]">
              اختر موضوعاً للقراءة أو الامتحان
            </span>
          </div>

          <div className="space-y-2.5 max-h-[70vh] overflow-y-auto pl-1">
            {chapters.map((ch, chIdx) => {
              const isCollapsed = collapsedChapters.has(ch.id);
              const chQuestionCount =
                ch.examQuestions.length +
                ch.topics.reduce((acc, t) => acc + t.questions.length, 0);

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
                      className="flex items-start gap-2 text-right flex-1 cursor-pointer"
                    >
                      <span className="mt-0.5 text-[var(--gold-dark)] shrink-0">
                        {isCollapsed ? (
                          <ChevronLeft className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-[var(--text-main)] leading-snug">
                          {chIdx + 1}. {ch.title}
                        </div>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">
                          {ch.topics.length} مواضيع
                          {ch.pageStart ? ` • ص ${ch.pageStart}` : ""}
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
                            className={`w-full text-right rounded-xl px-3 py-2.5 text-xs transition cursor-pointer flex items-center justify-between gap-2 border ${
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
                              <span className="truncate">{tp.title}</span>
                            </div>
                            <span
                              className={`shrink-0 text-xs ${
                                isSelected ? "text-white/85" : "text-[var(--text-muted)]"
                              }`}
                            >
                              {tp.pageStart ? `ص ${tp.pageStart}` : ""}
                            </span>
                          </button>
                        );
                      })}

                      {/* Chapter Comprehensive Exam Trigger */}
                      {chQuestionCount > 0 && (
                        <button
                          type="button"
                          onClick={() => openChapterExam(ch)}
                          className="w-full mt-1 rounded-xl px-3 py-2 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition border border-dashed border-[var(--gold)] text-[var(--gold-dark)] hover:bg-[var(--gold)] hover:text-white"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>امتحان شامل للفصل ({chQuestionCount} أسئلة)</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>

        {/* Left Column: Active Topic Explanation OR Interactive Exam */}
        <section className="lg:col-span-8">
          {activeExam ? (
            <QuizRunner
              title={activeExam.title}
              subtitle={activeExam.subtitle}
              questionsPool={activeExam.questions}
              allowLimitPicker={activeExam.mode !== "topic"}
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
                          افتح في PDF (ص {selectedTopic.pageStart}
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
                        ? "تمت الدراسة"
                        : "تحديد كمقروء"}
                    </span>
                  </button>
                </div>

                <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-main)]">
                  {selectedTopic.title}
                </h2>

                {selectedTopic.summary && (
                  <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                    {selectedTopic.summary}
                  </p>
                )}
              </div>

              {/* Classical Original Text Excerpt */}
              {selectedTopic.originalText && (
                <div
                  className="rounded-2xl p-4 sm:p-5 border-r-4 space-y-1.5"
                  style={{
                    backgroundColor: "var(--gold-soft)",
                    borderColor: "var(--gold)",
                  }}
                >
                  <div className="text-xs font-bold text-[var(--gold-dark)]">
                    من عبارة المتن:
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
                  <span>الشرح التفصيلي للموضوع</span>
                </div>
                <div className="riwaq-pill rounded-3xl p-5 sm:p-6">
                  <MarkdownContent content={selectedTopic.explanation} />
                </div>
              </div>

              {/* Key Points */}
              {selectedTopic.keyPoints && selectedTopic.keyPoints.length > 0 && (
                <div className="riwaq-pill rounded-3xl p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--gold-dark)]">
                    <ListChecks className="w-4 h-4" />
                    <span>خلاصة ونقاط رئيسية للحفظ</span>
                  </div>
                  <ul className="space-y-2">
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
                    <span>المصطلحات والتعاريف</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedTopic.terms.map((t, i) => (
                      <div key={i} className="riwaq-pill rounded-2xl p-4 space-y-1">
                        <div className="font-bold text-sm text-[var(--gold-dark)]">
                          {t.term}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                          {t.definition}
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
                    → الموضوع السابق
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
                    الموضوع التالي ←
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
                      اختبر فهمك في هذا الموضوع ({selectedTopic.questions.length} أسئلة)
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
