"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  LayoutList,
  RotateCcw,
  Square,
  XCircle,
} from "lucide-react";
import type { QuizQuestionPayload } from "@/db/schema";
import { isArabicAnswerMatch } from "@/lib/study-schema";
import {
  getDifficultyLabelLocalized,
  getLocaleDir,
  getOptionLetters,
  getQuestionTypeLabelLocalized,
  type Locale,
} from "@/lib/i18n";
import { useI18n } from "./i18n-provider";

export interface StudyQuizQuestion {
  id: number;
  scope: string;
  type: "mcq" | "true_false" | "fill_blank" | "short_answer";
  difficulty: string;
  question: string;
  payload: QuizQuestionPayload;
  explanation: string | null;
  sourceLabel?: string;
}

type AnswerValue =
  | { kind: "mcq"; selectedIndex: number | null }
  | { kind: "true_false"; selectedBool: boolean | null }
  | { kind: "fill_blank"; values: string[] }
  | { kind: "short_answer"; value: string };

function isQuestionAnswered(
  q: StudyQuizQuestion,
  ans: AnswerValue | undefined
): boolean {
  if (!ans) return false;
  if (q.type === "mcq" && ans.kind === "mcq") return ans.selectedIndex !== null;
  if (q.type === "true_false" && ans.kind === "true_false") {
    return ans.selectedBool !== null;
  }
  if (q.type === "fill_blank" && ans.kind === "fill_blank") {
    return ans.values.length > 0 && ans.values.every((v) => v.trim().length > 0);
  }
  if (q.type === "short_answer" && ans.kind === "short_answer") {
    return ans.value.trim().length > 0;
  }
  return false;
}

function gradeQuestion(
  q: StudyQuizQuestion,
  ans: AnswerValue | undefined,
  trueLabel: string,
  falseLabel: string
): { isCorrect: boolean; blankResults?: boolean[]; modelAnswerText: string } {
  if (q.type === "mcq" && "options" in q.payload) {
    const selected = ans?.kind === "mcq" ? ans.selectedIndex : null;
    return {
      isCorrect: selected === q.payload.correctIndex,
      modelAnswerText: q.payload.options[q.payload.correctIndex] ?? "",
    };
  }
  if (q.type === "true_false" && "correctAnswer" in q.payload) {
    const selected = ans?.kind === "true_false" ? ans.selectedBool : null;
    return {
      isCorrect: selected === q.payload.correctAnswer,
      modelAnswerText: q.payload.correctAnswer ? trueLabel : falseLabel,
    };
  }
  if (q.type === "fill_blank" && "blanks" in q.payload) {
    const userVals = ans?.kind === "fill_blank" ? ans.values : [];
    const blankResults = q.payload.blanks.map((acceptedList, idx) =>
      isArabicAnswerMatch(userVals[idx] ?? "", acceptedList)
    );
    return {
      isCorrect: blankResults.length > 0 && blankResults.every(Boolean),
      blankResults,
      modelAnswerText: q.payload.blanks
        .map((slot, idx) => `(${idx + 1}) ${slot[0] ?? ""}`)
        .join("  —  "),
    };
  }
  if (q.type === "short_answer" && "acceptedAnswers" in q.payload) {
    const userVal = ans?.kind === "short_answer" ? ans.value : "";
    return {
      isCorrect: isArabicAnswerMatch(userVal, q.payload.acceptedAnswers),
      modelAnswerText: q.payload.acceptedAnswers[0] ?? "",
    };
  }
  return { isCorrect: false, modelAnswerText: "" };
}

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QuizRunner({
  title,
  subtitle,
  questionsPool,
  allowLimitPicker = false,
  contentLocale = "ar",
  onBack,
  onFinished,
}: {
  title: string;
  subtitle?: string;
  questionsPool: StudyQuizQuestion[];
  allowLimitPicker?: boolean;
  contentLocale?: Locale;
  onBack: () => void;
  onFinished?: (scorePct: number) => void;
}) {
  const { locale, isRtl, t } = useI18n();
  const contentDir = getLocaleDir(contentLocale);
  const optionLetters = getOptionLetters(locale);
  const topRef = useRef<HTMLDivElement>(null);

  const [limit, setLimit] = useState<number>(
    allowLimitPicker && questionsPool.length > 15 ? 15 : questionsPool.length
  );
  const [seed, setSeed] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [submitted, setSubmitted] = useState(false);
  const [confirmUnanswered, setConfirmUnanswered] = useState(false);
  const [viewMode, setViewMode] = useState<"single" | "all">(
    allowLimitPicker && questionsPool.length >= 8 ? "single" : "all"
  );
  const [currentIdx, setCurrentIdx] = useState(0);

  const activeQuestions = useMemo(() => {
    const ordered = allowLimitPicker ? shuffleList(questionsPool) : questionsPool;
    return ordered.slice(0, Math.min(limit, ordered.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionsPool, limit, allowLimitPicker, seed]);

  useEffect(() => {
    if (currentIdx >= activeQuestions.length) {
      setCurrentIdx(0);
    }
  }, [activeQuestions.length, currentIdx]);

  const answeredCount = useMemo(
    () => activeQuestions.filter((q) => isQuestionAnswered(q, answers[q.id])).length,
    [activeQuestions, answers]
  );

  const unansweredCount = activeQuestions.length - answeredCount;
  const answeredPct =
    activeQuestions.length > 0
      ? Math.round((answeredCount / activeQuestions.length) * 100)
      : 0;

  const gradedResults = useMemo(() => {
    if (!submitted) return null;
    const map = new Map<
      number,
      { isCorrect: boolean; blankResults?: boolean[]; modelAnswerText: string }
    >();
    let correctCount = 0;
    for (const q of activeQuestions) {
      const r = gradeQuestion(
        q,
        answers[q.id],
        t.quiz.trueLabel,
        t.quiz.falseLabel
      );
      if (r.isCorrect) correctCount++;
      map.set(q.id, r);
    }
    const pct =
      activeQuestions.length > 0
        ? Math.round((correctCount / activeQuestions.length) * 100)
        : 0;
    return { map, correctCount, total: activeQuestions.length, pct };
  }, [submitted, activeQuestions, answers, t.quiz.trueLabel, t.quiz.falseLabel]);

  function finalizeSubmit() {
    setConfirmUnanswered(false);
    setSubmitted(true);
    setViewMode("all");
    let correctCount = 0;
    for (const q of activeQuestions) {
      if (
        gradeQuestion(q, answers[q.id], t.quiz.trueLabel, t.quiz.falseLabel)
          .isCorrect
      ) {
        correctCount++;
      }
    }
    const pct =
      activeQuestions.length > 0
        ? Math.round((correctCount / activeQuestions.length) * 100)
        : 0;
    onFinished?.(pct);
    window.requestAnimationFrame(() => {
      topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (unansweredCount > 0 && !confirmUnanswered) {
      setConfirmUnanswered(true);
      return;
    }
    finalizeSubmit();
  }

  function handleReset() {
    setAnswers({});
    setSubmitted(false);
    setConfirmUnanswered(false);
    setCurrentIdx(0);
    setSeed((s) => s + 1);
  }

  function setMcq(qId: number, idx: number) {
    if (submitted) return;
    setConfirmUnanswered(false);
    setAnswers((prev) => ({
      ...prev,
      [qId]: { kind: "mcq", selectedIndex: idx },
    }));
  }

  function setTrueFalse(qId: number, val: boolean) {
    if (submitted) return;
    setConfirmUnanswered(false);
    setAnswers((prev) => ({
      ...prev,
      [qId]: { kind: "true_false", selectedBool: val },
    }));
  }

  function setBlank(qId: number, blankCount: number, blankIdx: number, val: string) {
    if (submitted) return;
    setConfirmUnanswered(false);
    setAnswers((prev) => {
      const existing = prev[qId];
      const arr =
        existing?.kind === "fill_blank"
          ? [...existing.values]
          : Array(blankCount).fill("");
      arr[blankIdx] = val;
      return { ...prev, [qId]: { kind: "fill_blank", values: arr } };
    });
  }

  function setShortAnswer(qId: number, val: string) {
    if (submitted) return;
    setConfirmUnanswered(false);
    setAnswers((prev) => ({
      ...prev,
      [qId]: { kind: "short_answer", value: val },
    }));
  }

  function renderQuestionCard(q: StudyQuizQuestion, idx: number) {
    const ans = answers[q.id];
    const res = gradedResults?.map.get(q.id);

    return (
      <div
        key={q.id}
        className={`riwaq-pill rounded-3xl p-5 space-y-4 transition border ${
          res
            ? res.isCorrect
              ? "!border-emerald-500/50"
              : "!border-red-500/50"
            : ""
        }`}
      >
        {/* Question Meta Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="w-7 h-7 rounded-xl font-bold flex items-center justify-center text-white"
              style={{ backgroundColor: "var(--gold)" }}
            >
              {idx + 1}
            </span>
            <span className="px-2.5 py-1 rounded-full riwaq-pill-soft text-[var(--gold-dark)] font-medium">
              {getQuestionTypeLabelLocalized(q.type, locale)}
            </span>
            <span className="px-2.5 py-1 rounded-full riwaq-pill-soft text-[var(--text-muted)]">
              {getDifficultyLabelLocalized(q.difficulty, locale)}
            </span>
            {q.sourceLabel && (
              <span className="text-[var(--text-muted)]">• {q.sourceLabel}</span>
            )}
          </div>

          {res && (
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                res.isCorrect ? "text-emerald-600" : "text-red-600"
              }`}
            >
              {res.isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> {t.quiz.correctBadge}
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" /> {t.quiz.wrongBadge}
                </>
              )}
            </span>
          )}
        </div>

        {/* Question Body by Type */}
        {q.type === "fill_blank" && "blanks" in q.payload ? (
          <div
            dir={contentDir}
            className="text-sm sm:text-base font-semibold leading-10 text-[var(--text-main)] flex flex-wrap items-center gap-1.5 text-start"
          >
            {q.question.split(/_{3,}/).map((segment, segIdx, arr) => {
              const blanksCount =
                q.payload && "blanks" in q.payload ? q.payload.blanks.length : 0;
              const currentVal =
                ans?.kind === "fill_blank" ? ans.values[segIdx] ?? "" : "";
              const slotCorrect = res?.blankResults?.[segIdx];
              return (
                <span
                  key={segIdx}
                  className="inline-flex flex-wrap items-center gap-1.5"
                >
                  <span>{segment}</span>
                  {segIdx < arr.length - 1 && (
                    <input
                      type="text"
                      disabled={submitted}
                      value={currentVal}
                      onChange={(e) =>
                        setBlank(q.id, blanksCount, segIdx, e.target.value)
                      }
                      placeholder={`${t.quiz.blankPlaceholder} ${segIdx + 1}`}
                      className={`inline-block w-36 sm:w-44 rounded-xl px-3 py-1 text-base sm:text-sm font-medium border focus:outline-none transition ${
                        submitted
                          ? slotCorrect
                            ? "bg-emerald-500/10 border-emerald-500 text-emerald-700"
                            : "bg-red-500/10 border-red-500 text-red-700"
                          : "riwaq-pill-soft focus:border-[var(--gold)]"
                      }`}
                    />
                  )}
                </span>
              );
            })}
          </div>
        ) : (
          <p
            dir={contentDir}
            className="text-sm sm:text-base font-bold leading-relaxed text-[var(--text-main)] text-start"
          >
            {q.question}
          </p>
        )}

        {/* 1. MCQ Options */}
        {q.type === "mcq" && "options" in q.payload && (
          <div
            dir={contentDir}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            {q.payload.options.map((opt, optIdx) => {
              const isPicked =
                ans?.kind === "mcq" && ans.selectedIndex === optIdx;
              const isRightOption =
                "correctIndex" in q.payload && optIdx === q.payload.correctIndex;
              let stateStyle =
                "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]";
              if (!submitted && isPicked) {
                stateStyle =
                  "bg-[var(--gold)]/18 border-[var(--gold)] text-[var(--text-main)] font-semibold";
              } else if (submitted && isRightOption) {
                stateStyle =
                  "bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-semibold";
              } else if (submitted && isPicked && !isRightOption) {
                stateStyle =
                  "bg-red-500/15 border-red-500 text-red-700 dark:text-red-300";
              }

              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={submitted}
                  onClick={() => setMcq(q.id, optIdx)}
                  className={`text-start rounded-2xl px-4 py-3 text-sm border transition cursor-pointer disabled:cursor-default flex items-center gap-2.5 ${stateStyle}`}
                >
                  <span className="w-6 h-6 rounded-full riwaq-pill flex items-center justify-center text-xs font-bold shrink-0">
                    {optionLetters[optIdx] ?? optIdx + 1}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* 2. True / False */}
        {q.type === "true_false" && "correctAnswer" in q.payload && (
          <div className="grid grid-cols-2 gap-3 max-w-md">
            {[
              { label: t.quiz.trueLabel, value: true },
              { label: t.quiz.falseLabel, value: false },
            ].map((choice) => {
              const isPicked =
                ans?.kind === "true_false" && ans.selectedBool === choice.value;
              const isRight =
                "correctAnswer" in q.payload &&
                q.payload.correctAnswer === choice.value;
              let style =
                "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]";
              if (!submitted && isPicked) {
                style = "bg-[var(--gold)] text-white border-[var(--gold)]";
              } else if (submitted && isRight) {
                style =
                  "bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300";
              } else if (submitted && isPicked && !isRight) {
                style =
                  "bg-red-500/15 border-red-500 text-red-700 dark:text-red-300";
              }
              return (
                <button
                  key={String(choice.value)}
                  type="button"
                  disabled={submitted}
                  onClick={() => setTrueFalse(q.id, choice.value)}
                  className={`rounded-2xl py-3 text-sm font-bold border transition cursor-pointer disabled:cursor-default ${style}`}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        )}

        {/* 4. Exact Short Answer */}
        {q.type === "short_answer" && (
          <div className="space-y-1.5">
            <input
              type="text"
              dir={contentDir}
              disabled={submitted}
              value={ans?.kind === "short_answer" ? ans.value : ""}
              onChange={(e) => setShortAnswer(q.id, e.target.value)}
              placeholder={t.quiz.shortAnswerPlaceholder}
              className={`w-full rounded-2xl px-4 py-3 text-base sm:text-sm border focus:outline-none transition ${
                submitted
                  ? res?.isCorrect
                    ? "bg-emerald-500/10 border-emerald-500"
                    : "bg-red-500/10 border-red-500"
                  : "riwaq-pill-soft focus:border-[var(--gold)]"
              }`}
            />
            {!submitted && (
              <div className="text-xs text-[var(--text-muted)]">
                {t.quiz.shortAnswerHint}
              </div>
            )}
          </div>
        )}

        {/* Feedback + Explanation after submission */}
        {res && (
          <div
            className="rounded-2xl p-3.5 text-xs space-y-1.5"
            style={{ backgroundColor: "var(--gold-soft)" }}
          >
            {!res.isCorrect && (
              <div>
                <strong className="text-[var(--gold-dark)]">
                  {t.quiz.modelAnswerLabel}{" "}
                </strong>
                <span
                  dir={contentDir}
                  className="font-semibold text-[var(--text-main)]"
                >
                  {res.modelAnswerText}
                </span>
              </div>
            )}
            {q.explanation && (
              <div
                dir={contentDir}
                className="leading-relaxed text-[var(--text-main)] text-start"
              >
                <strong className="text-[var(--gold-dark)]">
                  {t.quiz.explanationLabel}{" "}
                </strong>
                {q.explanation}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={topRef} className="space-y-4 scroll-mt-20">
      {/* Exam Header */}
      <div className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--gold-dark)] hover:underline cursor-pointer"
          >
            {isRtl ? (
              <ArrowRight className="w-4 h-4" />
            ) : (
              <ArrowLeft className="w-4 h-4" />
            )}
            <span>{t.quiz.backToStudy}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* Step-by-step vs All toggle */}
            {!submitted && activeQuestions.length > 1 && (
              <div className="inline-flex items-center rounded-xl p-0.5 riwaq-pill-soft text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode("single")}
                  className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition ${
                    viewMode === "single"
                      ? "bg-[var(--gold)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <Square className="w-3 h-3" />
                  <span>{t.quiz.viewSingle}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("all")}
                  className={`px-2.5 py-1 rounded-lg inline-flex items-center gap-1 cursor-pointer transition ${
                    viewMode === "all"
                      ? "bg-[var(--gold)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <LayoutList className="w-3 h-3" />
                  <span>{t.quiz.viewAll}</span>
                </button>
              </div>
            )}

            {allowLimitPicker && questionsPool.length > 5 && !submitted && (
              <div className="flex items-center gap-1 text-xs">
                <span className="text-[var(--text-muted)] hidden sm:inline">
                  {t.quiz.questionCount}
                </span>
                {[5, 10, 20, questionsPool.length]
                  .filter(
                    (n, i, arr) => n <= questionsPool.length && arr.indexOf(n) === i
                  )
                  .map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setLimit(n);
                        setAnswers({});
                        setCurrentIdx(0);
                      }}
                      className={`px-2.5 py-1 rounded-xl font-semibold cursor-pointer transition ${
                        limit === n
                          ? "bg-[var(--gold)] text-white"
                          : "riwaq-pill-soft text-[var(--text-muted)]"
                      }`}
                    >
                      {n === questionsPool.length ? `${t.common.all} (${n})` : n}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[var(--text-main)]">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-[var(--text-muted)] mt-1">{subtitle}</p>
          )}
        </div>

        {/* Live Answered Progress Bar */}
        {!submitted && activeQuestions.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">
                {t.quiz.answeredProgress}{" "}
                <strong className="text-[var(--text-main)]">{answeredCount}</strong>{" "}
                {t.quiz.of} {activeQuestions.length}
              </span>
              <span className="font-bold text-[var(--gold-dark)]">
                {answeredPct}%
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${answeredPct}%`, backgroundColor: "var(--gold)" }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Score Banner after Submission */}
      {gradedResults && (
        <div
          className="rounded-3xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md"
          style={{
            background:
              gradedResults.pct >= 60
                ? "linear-gradient(135deg, #0A1F3E 0%, #15386B 100%)"
                : "linear-gradient(135deg, #3D1F1F 0%, #592626 100%)",
          }}
        >
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: "var(--gold)" }}
            >
              <Award className="w-7 h-7 text-white" />
            </div>
            <div>
              <div className="text-xl font-bold">
                {t.quiz.yourScore} {gradedResults.correctCount} {t.quiz.of}{" "}
                {gradedResults.total} ({gradedResults.pct}%)
              </div>
              <p className="text-xs text-white/80 mt-1">
                {gradedResults.pct >= 85
                  ? t.quiz.msgExcellent
                  : gradedResults.pct >= 60
                  ? t.quiz.msgGood
                  : t.quiz.msgReview}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-center"
            style={{ backgroundColor: "var(--gold)" }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t.quiz.retryExam}</span>
          </button>
        </div>
      )}

      {/* Questions List */}
      {activeQuestions.length === 0 ? (
        <div className="riwaq-pill rounded-3xl p-8 text-center text-sm text-[var(--text-muted)]">
          {t.quiz.noQuestions}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {viewMode === "single" && !submitted ? (
            <>
              {/* Compact Question Number Dots Navigator */}
              <div className="riwaq-pill rounded-2xl p-2.5 flex items-center gap-1.5 overflow-x-auto">
                {activeQuestions.map((q, i) => {
                  const answered = isQuestionAnswered(q, answers[q.id]);
                  const active = i === currentIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(i)}
                      className={`w-8 h-8 rounded-xl text-xs font-bold shrink-0 transition cursor-pointer border ${
                        active
                          ? "bg-[var(--navy)] text-white border-[var(--navy)]"
                          : answered
                          ? "bg-[var(--gold)]/20 text-[var(--gold-dark)] border-[var(--gold)]/50"
                          : "riwaq-pill-soft text-[var(--text-muted)]"
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>

              {activeQuestions[currentIdx] &&
                renderQuestionCard(activeQuestions[currentIdx], currentIdx)}

              {/* Prev / Next Controls */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2.5 rounded-2xl text-xs font-semibold riwaq-pill disabled:opacity-40 cursor-pointer"
                >
                  {isRtl ? `→ ${t.quiz.prevQuestion}` : `← ${t.quiz.prevQuestion}`}
                </button>

                <span className="text-xs text-[var(--text-muted)] font-medium">
                  {t.quiz.questionWord} {currentIdx + 1} {t.quiz.of}{" "}
                  {activeQuestions.length}
                </span>

                {currentIdx < activeQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIdx((i) =>
                        Math.min(activeQuestions.length - 1, i + 1)
                      )
                    }
                    className="px-4 py-2.5 rounded-2xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: "var(--navy)" }}
                  >
                    {isRtl ? `${t.quiz.nextQuestion} ←` : `${t.quiz.nextQuestion} →`}
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-2xl text-xs font-bold text-white cursor-pointer hover:opacity-95"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    {t.quiz.submitAnswers}
                  </button>
                )}
              </div>
            </>
          ) : (
            activeQuestions.map((q, idx) => renderQuestionCard(q, idx))
          )}

          {/* Unanswered Questions Soft Confirmation */}
          {!submitted && confirmUnanswered && unansweredCount > 0 && (
            <div className="rounded-3xl p-4 border border-amber-500/40 bg-amber-500/10 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 font-medium leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  {t.quiz.unansweredWarnPrefix} <strong>{unansweredCount}</strong>{" "}
                  {t.quiz.unansweredWarnSuffix}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={finalizeSubmit}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                  style={{ backgroundColor: "var(--gold)" }}
                >
                  {t.quiz.confirmSubmitNow}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUnanswered(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold riwaq-pill text-[var(--text-main)] cursor-pointer"
                >
                  {t.quiz.reviewQuestions}
                </button>
              </div>
            </div>
          )}

          {!submitted && (viewMode === "all" || currentIdx < activeQuestions.length - 1) && (
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="submit"
                className="w-full sm:w-auto px-7 py-3 rounded-2xl text-sm font-bold text-white cursor-pointer hover:opacity-95 shadow-sm"
                style={{ backgroundColor: "var(--gold)" }}
              >
                {t.quiz.submitAnswers}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
