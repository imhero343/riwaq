"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileText,
  List,
  MessageSquarePlus,
  MessageSquare,
  Pencil,
  Quote,
  X,
} from "lucide-react";
import { MarkdownContent, renderInlineBold } from "@/components/markdown-content";
import { QuestionEditor, TopicEditor } from "@/components/review/content-editors";
import type { BookReviewData, ReviewNoteView, ReviewQuestion, ReviewTopic } from "@/lib/review-data";
import type { ReviewStatus } from "@/lib/review";
import type { StudyContent } from "@/lib/study-content";

/* ------------------------------------------------------------------ helpers */

const TYPE_LABEL: Record<string, string> = {
  mcq: "اختيار من متعدد",
  true_false: "صح أو خطأ",
  fill_blank: "أكمل الفراغ",
  short_answer: "إجابة قصيرة",
};

const STATUS_META: Record<ReviewStatus, { label: string; active: string }> = {
  pending: { label: "لم يُراجَع", active: "bg-[var(--surface)] text-[var(--text-main)] shadow-xs" },
  needs_fix: { label: "يحتاج تصحيح", active: "bg-amber-500 text-white shadow-xs" },
  approved: { label: "معتمد", active: "bg-emerald-600 text-white shadow-xs" },
};

function StatusIcon({ status, className = "w-4 h-4" }: { status: ReviewStatus; className?: string }) {
  if (status === "approved") return <CheckCircle2 className={`${className} text-emerald-600`} aria-label="معتمد" />;
  if (status === "needs_fix") return <AlertTriangle className={`${className} text-amber-600`} aria-label="يحتاج تصحيح" />;
  return <Circle className={`${className} text-[var(--text-muted)]`} aria-label="لم يُراجَع" />;
}

const norm = (s: string) =>
  s
    .replace(/[ً-ْٰ]/g, "") // harakat
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Does this block contain (or sit inside) a note's quote? */
function quoteHits(blockText: string, quote: string | null) {
  if (!quote) return false;
  const b = norm(blockText);
  const q = norm(quote);
  if (q.length < 3) return false;
  return b.includes(q) || (b.length >= 12 && q.includes(b));
}

/** Split markdown into commentable blocks: one per paragraph/heading, lists kept together. */
function splitBlocks(md: string): string[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  let list: string[] = [];
  // Lists and tables stay together as one block.
  const isList = (l: string) => /^(\s*[-*•]\s+|\s*\d+[.)]\s+|\s*\|)/.test(l);
  for (const raw of lines) {
    if (!raw.trim()) {
      if (list.length) blocks.push(list.join("\n"));
      list = [];
      continue;
    }
    if (isList(raw)) {
      list.push(raw);
      continue;
    }
    if (list.length) {
      blocks.push(list.join("\n"));
      list = [];
    }
    blocks.push(raw);
  }
  if (list.length) blocks.push(list.join("\n"));
  return blocks;
}

interface ComposerTarget {
  topicId: number;
  questionId: number | null;
  quote: string;
  where: string;
}

/* ------------------------------------------------------------------ main */

export function ReviewWorkspace({
  data,
  initialTopicId,
  initialNoteId = null,
  currentUserName,
  isStaff,
}: {
  data: BookReviewData;
  initialTopicId: number | null;
  initialNoteId?: number | null;
  currentUserName: string;
  isStaff: boolean;
}) {
  const router = useRouter();
  const allTopics = useMemo(() => data.chapters.flatMap((c) => c.topics), [data.chapters]);
  const firstUnreviewed = allTopics.find((t) => t.reviewStatus !== "approved")?.id ?? allTopics[0]?.id ?? null;
  const [topicId, setTopicId] = useState<number | null>(
    initialTopicId && allTopics.some((t) => t.id === initialTopicId) ? initialTopicId : firstUnreviewed
  );
  const [showPdf, setShowPdf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [composer, setComposer] = useState<ComposerTarget | null>(null);
  const [selection, setSelection] = useState<{ text: string; questionId: number | null } | null>(null);
  const [editing, setEditing] = useState<{ kind: "topic" } | { kind: "question"; question: ReviewQuestion; label: string } | null>(null);
  const articleRef = useRef<HTMLDivElement>(null);

  const topic = allTopics.find((t) => t.id === topicId) ?? null;
  const topicIndex = topic ? allTopics.findIndex((t) => t.id === topic.id) : -1;
  const chapter = topic ? data.chapters.find((c) => c.topics.some((t) => t.id === topic.id)) ?? null : null;
  const isLastInChapter = Boolean(chapter && topic && chapter.topics[chapter.topics.length - 1]?.id === topic.id);
  const approvedCount = allTopics.filter((t) => t.reviewStatus === "approved").length;
  const pct = allTopics.length ? Math.round((approvedCount / allTopics.length) * 100) : 0;
  const topicNotes = data.notes.filter((n) => n.topicId === topicId);
  const shownQuestions = topic
    ? [...topic.questions, ...(isLastInChapter && chapter ? chapter.examQuestions : [])]
    : [];

  function editNote(note: ReviewNoteView) {
    const q = note.questionId ? shownQuestions.find((x) => x.id === note.questionId) : null;
    if (q) setEditing({ kind: "question", question: q, label: "السؤال" });
    else setEditing({ kind: "topic" });
  }

  // Coming from the admin notes list: jump to the note's place.
  useEffect(() => {
    if (!initialNoteId) return;
    const t = setTimeout(() => {
      const el = document.getElementById(`note-anchor-${initialNoteId}`) ?? document.getElementById(`note-item-${initialNoteId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 300);
    return () => clearTimeout(t);
  }, [initialNoteId]);
  const openNotes = topicNotes.filter((n) => n.status === "open");

  const volume =
    data.volumes.find((v) => v.volumeNumber === (chapter?.volumeNumber ?? 1) && v.pdfUrl) ??
    data.volumes.find((v) => v.pdfUrl) ??
    null;
  const pdfSrc = volume?.pdfUrl ? `${volume.pdfUrl}${topic?.pageStart ? `#page=${topic.pageStart}` : ""}` : null;

  function selectTopic(id: number) {
    setTopicId(id);
    setListOpen(false);
    setComposer(null);
    setSelection(null);
    setEditing(null);
    router.replace(`?topic=${id}`, { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Text selection inside the topic → "comment on selected text"
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const sel = window.getSelection();
        const text = sel?.toString().trim() ?? "";
        const anchor = sel?.anchorNode;
        if (!text || text.length < 3 || !anchor || !articleRef.current?.contains(anchor)) {
          setSelection(null);
          return;
        }
        const el = (anchor.nodeType === 1 ? (anchor as Element) : anchor.parentElement)?.closest("[data-question-id]");
        setSelection({ text: text.slice(0, 1500), questionId: el ? Number(el.getAttribute("data-question-id")) : null });
      }, 250);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      document.removeEventListener("selectionchange", onChange);
      clearTimeout(timer);
    };
  }, []);

  const openComposer = useCallback(
    (target: Omit<ComposerTarget, "topicId">) => {
      if (!topic) return;
      setSelection(null);
      window.getSelection()?.removeAllRanges();
      setComposer({ topicId: topic.id, ...target });
    },
    [topic]
  );

  async function setStatus(status: ReviewStatus, goNext = false) {
    if (!topic || status === topic.reviewStatus) return;
    if (status === "approved" && openNotes.length > 0) {
      const ok = confirm(
        `في هذا الموضوع ${openNotes.length} ملاحظة مفتوحة.\nاعتماده يعني أن الملاحظات عولجت. هل تريد اعتماده وإغلاق الملاحظات؟`
      );
      if (!ok) return;
    }
    setBusy(true);
    try {
      if (status === "approved") {
        for (const n of openNotes) {
          await fetch(`/api/review/notes/${n.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: "resolved" }),
          });
        }
      }
      const res = await fetch(`/api/review/topics/${topic.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        alert(d.error ?? "تعذّر الحفظ");
        return;
      }
      if (goNext && topicIndex >= 0 && topicIndex < allTopics.length - 1) selectTopic(allTopics[topicIndex + 1].id);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
      {/* Book bar */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <Link href="/review" className="text-xs text-[var(--text-muted)] hover:text-[var(--gold-dark)] inline-flex items-center gap-1">
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            <span>كتبي</span>
          </Link>
          <h1 className="text-lg sm:text-xl font-bold leading-snug">{data.book.title}</h1>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="text-[var(--text-muted)]">
            معتمد {approvedCount} من {allTopics.length}
          </span>
          <div className="w-28 h-1.5 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "#16a34a" }} />
          </div>
          <button
            type="button"
            onClick={() => setListOpen(true)}
            className="lg:hidden inline-flex items-center gap-1 px-3 py-1.5 rounded-lg riwaq-pill cursor-pointer"
          >
            <List className="w-3.5 h-3.5" aria-hidden />
            الفهرست
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <TopicIndex
          data={data}
          currentId={topicId}
          onSelect={selectTopic}
          open={listOpen}
          onClose={() => setListOpen(false)}
        />

        {topic ? (
          <div className={`${showPdf ? "lg:col-span-5" : "lg:col-span-8"} space-y-4 pb-28`}>
            {/* Status: always switchable */}
            <div className="riwaq-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  حالة الموضوع
                  {topic.reviewedByName && topic.reviewStatus !== "pending" && <span> — آخر تحديث: {topic.reviewedByName}</span>}
                </span>
                {isStaff && (
                  <button
                    type="button"
                    onClick={() => setEditing({ kind: "topic" })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg riwaq-pill font-semibold text-[var(--gold-dark)] cursor-pointer hover:border-[var(--gold)]"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden />
                    تعديل الشرح
                  </button>
                )}
              </div>
              <div className="inline-flex p-1 rounded-xl riwaq-pill" role="radiogroup" aria-label="حالة المراجعة">
                {(["pending", "needs_fix", "approved"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={topic.reviewStatus === s}
                    disabled={busy}
                    onClick={() => setStatus(s)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-60 ${
                      topic.reviewStatus === s ? STATUS_META[s].active : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                    }`}
                  >
                    <StatusIcon status={s} className={`w-3.5 h-3.5 ${topic.reviewStatus === s && s !== "pending" ? "!text-white" : ""}`} />
                    {STATUS_META[s].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 px-1">
              <MessageSquarePlus className="w-3.5 h-3.5 text-amber-600" aria-hidden />
              <span>للتعليق على مكان معيّن: اضغط أيقونة التعليق جنب الفقرة، أو ظلّل النص بالماوس أو بإصبعك.</span>
            </div>

            <div ref={articleRef} className="space-y-4">
              <article className="riwaq-card p-4 sm:p-6 space-y-5">
                <header className="space-y-2">
                  <div className="text-xs text-[var(--text-muted)]">{chapter?.title}</div>
                  <h2 className="text-xl font-bold leading-snug">{topic.title}</h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    {topic.pageStart && (
                      <span className="text-[var(--text-muted)]">
                        الصفحات {topic.pageStart}
                        {topic.pageEnd && topic.pageEnd !== topic.pageStart ? `–${topic.pageEnd}` : ""}
                      </span>
                    )}
                    {pdfSrc && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowPdf((s) => !s)}
                          className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg riwaq-pill cursor-pointer hover:border-[var(--gold)]"
                        >
                          <FileText className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
                          {showPdf ? "إخفاء الكتاب" : "عرض صفحات الكتاب جنب الشرح"}
                        </button>
                        <a href={pdfSrc} target="_blank" rel="noreferrer" className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg riwaq-pill">
                          <FileText className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
                          فتح الصفحات في الكتاب
                        </a>
                      </>
                    )}
                  </div>
                </header>

                {topic.content && topic.content.segments.length > 0 ? (
                  <ContentReview content={topic.content} notes={topicNotes} onComment={openComposer} />
                ) : (
                  <>
                {topic.originalText && (
                  <Section title="المتن">
                    <Commentable text={topic.originalText} notes={topicNotes} where="المتن" onComment={openComposer}>
                      <p className="font-classical text-lg leading-loose">«{topic.originalText}»</p>
                    </Commentable>
                  </Section>
                )}

                {topic.summary && (
                  <Section title="الخلاصة">
                    <Commentable text={topic.summary} notes={topicNotes} where="الخلاصة" onComment={openComposer}>
                      <p className="text-sm text-[var(--text-muted)] leading-relaxed">{topic.summary}</p>
                    </Commentable>
                  </Section>
                )}

                <Section title="الشرح">
                  <div className="space-y-1 text-[15px] leading-8">
                    {splitBlocks(topic.explanation).map((block, i) => (
                      <Commentable key={i} text={block} notes={topicNotes} where={`الشرح — فقرة ${i + 1}`} onComment={openComposer}>
                        <MarkdownContent content={block} dir="rtl" />
                      </Commentable>
                    ))}
                  </div>
                </Section>

                {topic.keyPoints.length > 0 && (
                  <Section title="النقاط الرئيسية">
                    <div className="space-y-1">
                      {topic.keyPoints.map((kp, i) => (
                        <Commentable key={i} text={kp} notes={topicNotes} where={`النقاط الرئيسية — ${i + 1}`} onComment={openComposer}>
                          <p className="text-sm leading-relaxed">• {kp}</p>
                        </Commentable>
                      ))}
                    </div>
                  </Section>
                )}

                {topic.terms.length > 0 && (
                  <Section title="المصطلحات">
                    <div className="space-y-1">
                      {topic.terms.map((t, i) => (
                        <Commentable
                          key={i}
                          text={`${t.term}: ${t.definition}`}
                          notes={topicNotes}
                          where={`المصطلح «${t.term}»`}
                          onComment={openComposer}
                        >
                          <p className="text-sm leading-relaxed">
                            <strong>{t.term}:</strong> <span className="text-[var(--text-muted)]">{t.definition}</span>
                          </p>
                        </Commentable>
                      ))}
                    </div>
                  </Section>
                )}
                {topic.content && <BookQuestionsReview items={topic.content.book_questions} notes={topicNotes} onComment={openComposer} />}
                  </>
                )}
              </article>

              <QuestionsBlock
                title={`أسئلة الموضوع (${topic.questions.length})`}
                questions={topic.questions}
                notes={topicNotes}
                onComment={openComposer}
                onEdit={isStaff ? (q, label) => setEditing({ kind: "question", question: q, label }) : undefined}
              />
              {isLastInChapter && chapter && chapter.examQuestions.length > 0 && (
                <QuestionsBlock
                  title={`أسئلة امتحان الفصل (${chapter.examQuestions.length})`}
                  questions={chapter.examQuestions}
                  notes={topicNotes}
                  onComment={openComposer}
                  onEdit={isStaff ? (q, label) => setEditing({ kind: "question", question: q, label: `${label} من امتحان الفصل` }) : undefined}
                />
              )}
            </div>

            <NotesList
              notes={topicNotes}
              topic={topic}
              isStaff={isStaff}
              currentUserName={currentUserName}
              onEdit={isStaff ? editNote : undefined}
              onGeneral={() => openComposer({ questionId: null, quote: "", where: "ملاحظة عامة على الموضوع" })}
            />
          </div>
        ) : (
          <div className="lg:col-span-8 riwaq-card p-8 text-center text-sm text-[var(--text-muted)]">لا توجد مواضيع لهذا الكتاب.</div>
        )}

        {topic && showPdf && pdfSrc && (
          <div className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20">
            <iframe
              key={pdfSrc}
              src={pdfSrc}
              title={`صفحات ${data.book.title}`}
              className="w-full h-[calc(100vh-7rem)] rounded-2xl border border-[var(--border-soft)] bg-white"
            />
          </div>
        )}
      </div>

      {/* Floating "comment on selection" */}
      {selection && !composer && (
        <div className="fixed z-50 bottom-24 inset-x-0 flex justify-center px-4 pointer-events-none">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() =>
              openComposer({
                questionId: selection.questionId,
                quote: selection.text,
                where: selection.questionId ? "سؤال — النص المحدد" : "النص المحدد",
              })
            }
            className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold text-white shadow-xl cursor-pointer"
            style={{ backgroundColor: "#b45309" }}
          >
            <MessageSquarePlus className="w-4 h-4" aria-hidden />
            علّق على النص المحدد
          </button>
        </div>
      )}

      {composer && <Composer target={composer} onClose={() => setComposer(null)} />}
      {topic && editing?.kind === "topic" && <TopicEditor key={topic.id} topic={topic} notes={topicNotes} onClose={() => setEditing(null)} />}
      {editing?.kind === "question" && (
        <QuestionEditor key={editing.question.id} question={editing.question} label={editing.label} notes={topicNotes} onClose={() => setEditing(null)} />
      )}

      {/* Bottom bar */}
      {topic && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-[var(--surface)]/95 backdrop-blur border-t border-[var(--border-soft)] pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={topicIndex <= 0}
                onClick={() => selectTopic(allTopics[topicIndex - 1].id)}
                className="px-3 py-2 rounded-xl text-xs riwaq-pill disabled:opacity-40 cursor-pointer"
              >
                → السابق
              </button>
              <button
                type="button"
                disabled={topicIndex >= allTopics.length - 1}
                onClick={() => selectTopic(allTopics[topicIndex + 1].id)}
                className="px-3 py-2 rounded-xl text-xs riwaq-pill disabled:opacity-40 cursor-pointer"
              >
                التالي ←
              </button>
              <span className="hidden sm:inline text-xs text-[var(--text-muted)]">
                {topicIndex + 1} / {allTopics.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {openNotes.length > 0 && (
                <span className="text-xs text-amber-700 dark:text-amber-300">{openNotes.length} ملاحظة مفتوحة</span>
              )}
              {topic.reviewStatus !== "approved" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStatus("approved", true)}
                  className="px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "#15803d" }}
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden />
                  اعتماد والانتقال للتالي
                </button>
              ) : (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" aria-hidden />
                  معتمد
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ index */

type Filter = "all" | ReviewStatus;

function TopicIndex({
  data,
  currentId,
  onSelect,
  open,
  onClose,
}: {
  data: BookReviewData;
  currentId: number | null;
  onSelect: (id: number) => void;
  open: boolean;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const currentChapterId = data.chapters.find((c) => c.topics.some((t) => t.id === currentId))?.id ?? null;
  const [collapsed, setCollapsed] = useState<Set<number>>(
    () => new Set(data.chapters.filter((c) => c.id !== currentChapterId).map((c) => c.id))
  );
  const all = data.chapters.flatMap((c) => c.topics);
  const count = (f: Filter) => (f === "all" ? all.length : all.filter((t) => t.reviewStatus === f).length);
  const openCount = (id: number) => data.notes.filter((n) => n.topicId === id && n.status === "open").length;

  useEffect(() => {
    if (currentChapterId === null) return;
    setCollapsed((prev) => {
      if (!prev.has(currentChapterId)) return prev;
      const next = new Set(prev);
      next.delete(currentChapterId);
      return next;
    });
  }, [currentChapterId]);

  return (
    <aside
      className={`${
        open ? "fixed inset-0 z-50 bg-[var(--surface)] p-4 overflow-y-auto" : "hidden"
      } lg:block lg:static lg:z-auto lg:bg-transparent lg:p-0 lg:col-span-4 lg:sticky lg:top-20`}
    >
      <div className="lg:bg-[var(--surface)] lg:border lg:border-[var(--border-soft)] lg:rounded-3xl lg:p-4 space-y-3 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm">فهرست المواضيع</h2>
          <button type="button" aria-label="إغلاق" onClick={onClose} className="lg:hidden w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center">
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          {(
            [
              ["all", "الكل"],
              ["pending", "لم يُراجَع"],
              ["needs_fix", "يحتاج تصحيح"],
              ["approved", "معتمد"],
            ] as const
          ).map(([f, label]) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={`px-2 py-1.5 rounded-lg inline-flex items-center justify-between gap-1 cursor-pointer border ${
                filter === f
                  ? "border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold"
                  : "border-[var(--border-soft)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
              }`}
            >
              <span>{label}</span>
              <span className="tabular-nums">{count(f)}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {data.chapters.map((ch, ci) => {
            const topics = ch.topics.filter((t) => filter === "all" || t.reviewStatus === filter);
            if (topics.length === 0) return null;
            const done = ch.topics.filter((t) => t.reviewStatus === "approved").length;
            const isCollapsed = filter === "all" && collapsed.has(ch.id);
            return (
              <div key={ch.id} className="rounded-xl border border-[var(--border-soft)] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() =>
                    setCollapsed((prev) => {
                      const next = new Set(prev);
                      if (next.has(ch.id)) next.delete(ch.id);
                      else next.add(ch.id);
                      return next;
                    })
                  }
                  className="w-full text-start px-3 py-2.5 flex items-start gap-2 cursor-pointer bg-[var(--pill-soft)]"
                >
                  <ChevronDown className={`w-4 h-4 mt-0.5 shrink-0 transition-transform ${isCollapsed ? "rtl:rotate-90 ltr:-rotate-90" : ""}`} aria-hidden />
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-bold leading-snug">
                      {ci + 1}. {ch.title}
                    </span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="flex-1 h-1 rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
                        <span
                          className="block h-full rounded-full"
                          style={{ width: `${(done / Math.max(1, ch.topics.length)) * 100}%`, backgroundColor: "#16a34a" }}
                        />
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {done}/{ch.topics.length}
                      </span>
                    </span>
                  </span>
                </button>
                {!isCollapsed && (
                  <ul className="divide-y divide-[var(--border-soft)]">
                    {topics.map((t) => {
                      const ti = ch.topics.indexOf(t);
                      const oc = openCount(t.id);
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => onSelect(t.id)}
                            aria-current={t.id === currentId ? "true" : undefined}
                            className={`w-full text-start px-3 py-2.5 text-xs flex items-start gap-2 cursor-pointer ${
                              t.id === currentId ? "bg-[var(--gold-soft)]" : "hover:bg-[var(--pill-soft)]"
                            }`}
                          >
                            <StatusIcon status={t.reviewStatus} className="w-4 h-4 shrink-0 mt-0.5" />
                            <span className="text-[10px] text-[var(--text-muted)] tabular-nums mt-0.5 shrink-0">
                              {ci + 1}.{ti + 1}
                            </span>
                            <span className={`flex-1 min-w-0 leading-relaxed ${t.id === currentId ? "font-semibold text-[var(--gold-dark)]" : ""}`}>
                              {t.title}
                            </span>
                            {oc > 0 && (
                              <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                <MessageSquare className="w-3 h-3" aria-hidden />
                                {oc}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ content */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-bold text-[var(--gold-dark)]">{title}</h3>
      {children}
    </section>
  );
}

/** A block the teacher can comment on; highlighted when a note points at it. */
function Commentable({
  text,
  notes,
  where,
  questionId = null,
  onComment,
  children,
}: {
  text: string;
  notes: ReviewNoteView[];
  where: string;
  questionId?: number | null;
  onComment: (t: { questionId: number | null; quote: string; where: string }) => void;
  children: React.ReactNode;
}) {
  const hits = notes.filter(
    (n) => (questionId === null ? !n.questionId : n.questionId === questionId) && quoteHits(text, n.quote)
  );
  const open = hits.filter((n) => n.status === "open").length;
  return (
    <div
      id={hits[0] ? `note-anchor-${hits[0].id}` : undefined}
      className={`group relative rounded-lg pe-9 ps-2 -ms-2 py-0.5 transition ${
        open ? "bg-amber-500/12 ring-1 ring-amber-500/40" : hits.length ? "bg-emerald-500/8" : "hover:bg-[var(--pill-soft)]"
      }`}
    >
      {children}
      <button
        type="button"
        aria-label={`أضف ملاحظة على: ${where}`}
        title="أضف ملاحظة هنا"
        onClick={() => onComment({ questionId, quote: text.replace(/\*\*/g, "").slice(0, 1500), where })}
        className={`absolute top-1 end-1 w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer transition ${
          open
            ? "bg-amber-500 text-white"
            : "text-amber-700 dark:text-amber-300 opacity-60 sm:opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-amber-500/15"
        }`}
      >
        {open ? <span className="text-[11px] font-bold">{open}</span> : <MessageSquarePlus className="w-4 h-4" aria-hidden />}
      </button>
    </div>
  );
}

function answerOf(q: ReviewQuestion): { options?: Array<{ text: string; correct: boolean }>; line?: string } {
  const p = q.payload as Record<string, unknown>;
  if (q.type === "mcq" && Array.isArray(p.options)) {
    return { options: (p.options as string[]).map((o, i) => ({ text: o, correct: i === p.correctIndex })) };
  }
  if (q.type === "true_false") return { line: `الجواب: ${p.correctAnswer ? "صح" : "خطأ"}` };
  if (q.type === "fill_blank" && Array.isArray(p.blanks)) {
    return { line: `الفراغات: ${(p.blanks as string[][]).map((b) => b.join(" / ")).join(" ، ")}` };
  }
  if (Array.isArray(p.acceptedAnswers)) return { line: `الأجوبة المقبولة: ${(p.acceptedAnswers as string[]).join(" / ")}` };
  return {};
}

function QuestionsBlock({
  title,
  questions,
  notes,
  onComment,
  onEdit,
}: {
  title: string;
  questions: ReviewQuestion[];
  notes: ReviewNoteView[];
  onComment: (t: { questionId: number | null; quote: string; where: string }) => void;
  onEdit?: (q: ReviewQuestion, label: string) => void;
}) {
  if (questions.length === 0) return null;
  return (
    <section className="riwaq-card p-4 sm:p-6 space-y-3">
      <h3 className="text-sm font-bold">{title}</h3>
      <ol className="space-y-4">
        {questions.map((q, i) => {
          const ans = answerOf(q);
          const where = `السؤال ${i + 1}`;
          return (
            <li key={q.id} data-question-id={q.id} className="space-y-1.5 pb-4 border-b border-[var(--border-soft)] last:border-0 last:pb-0">
              <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>{where}</span>
                <span className="flex items-center gap-2">
                  <span>{TYPE_LABEL[q.type] ?? q.type}</span>
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(q, where)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md riwaq-pill font-semibold text-[var(--gold-dark)] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" aria-hidden />
                      تعديل
                    </button>
                  )}
                </span>
              </div>
              <Commentable text={q.question} notes={notes} where={`${where} — نص السؤال`} questionId={q.id} onComment={onComment}>
                <p className="text-sm font-semibold leading-relaxed">{q.question}</p>
              </Commentable>
              {ans.options?.map((o, oi) => (
                <Commentable key={oi} text={o.text} notes={notes} where={`${where} — الخيار ${oi + 1}`} questionId={q.id} onComment={onComment}>
                  <p className={`text-sm leading-relaxed ${o.correct ? "font-semibold text-emerald-700 dark:text-emerald-300" : ""}`}>
                    {oi + 1}) {o.text}
                    {o.correct ? " ✓ (الصحيح)" : ""}
                  </p>
                </Commentable>
              ))}
              {ans.line && (
                <Commentable text={ans.line} notes={notes} where={`${where} — الجواب`} questionId={q.id} onComment={onComment}>
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">{ans.line}</p>
                </Commentable>
              )}
              {q.explanation && (
                <Commentable text={q.explanation} notes={notes} where={`${where} — التعليل`} questionId={q.id} onComment={onComment}>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">التعليل: {q.explanation}</p>
                </Commentable>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}


/** Review view for paragraph-by-paragraph content: every piece is commentable. */
function ContentReview({
  content,
  notes,
  onComment,
}: {
  content: StudyContent;
  notes: ReviewNoteView[];
  onComment: (t: { questionId: number | null; quote: string; where: string }) => void;
}) {
  const blocks = (md: string, where: string) =>
    splitBlocks(md).map((block, i) => (
      <Commentable key={i} text={block} notes={notes} where={`${where} — ${i + 1}`} onComment={onComment}>
        <MarkdownContent content={block} dir="rtl" />
      </Commentable>
    ));
  return (
    <>
      {content.matn && (
        <Section title="المتن">
          <Commentable text={content.matn} notes={notes} where="المتن" onComment={onComment}>
            <p className="font-classical text-lg leading-loose">«{content.matn}»</p>
          </Commentable>
        </Section>
      )}
      {content.matn_explanation && (
        <Section title="المعنى الإجمالي">
          <div className="space-y-1 text-[15px] leading-8">{blocks(content.matn_explanation, "المعنى الإجمالي")}</div>
        </Section>
      )}
      {content.segments.map((seg, n) => {
        const where = `الفقرة ${n + 1}`;
        return (
          <section key={n} className="space-y-2 pt-4 border-t border-dashed border-[var(--border-soft)]">
            <h3 className="text-xs font-bold text-[var(--gold-dark)]">{where}</h3>
            <Commentable text={seg.text} notes={notes} where={`${where} — ${seg.kind === "idea" ? "الفكرة" : "نص الكتاب"}`} onComment={onComment}>
              <p className="font-classical text-[17px] leading-loose border-s-2 border-[var(--gold)] ps-3">
                <span className="block text-[10px] font-sans font-bold text-[var(--gold-dark)]">{seg.kind === "idea" ? "الفكرة" : "نص الكتاب"}</span>
                {seg.text}
              </p>
            </Commentable>
            <div className="space-y-1 text-[15px] leading-8">{blocks(seg.explanation, `${where} — الشرح`)}</div>
            {seg.examples.map((ex, k) => (
              <Commentable key={`e${k}`} text={`${ex.text} ${ex.note}`} notes={notes} where={`${where} — مثال ${k + 1}`} onComment={onComment}>
                <p className="text-sm leading-relaxed">
                  💡 <span className="font-classical font-bold">{ex.text}</span>
                  {ex.note && <span className="text-[var(--text-muted)]"> — {ex.note}</span>}
                </p>
              </Commentable>
            ))}
            {seg.i3rab.map((x, k) => (
              <Commentable key={`i${k}`} text={`${x.word}: ${x.analysis}`} notes={notes} where={`${where} — إعراب «${x.word}»`} onComment={onComment}>
                <p className="text-sm leading-relaxed">
                  <strong>إعراب {x.word}:</strong> <span className="text-[var(--text-muted)]">{x.analysis}</span>
                </p>
              </Commentable>
            ))}
            {seg.note && (
              <Commentable text={seg.note} notes={notes} where={`${where} — تنبيه`} onComment={onComment}>
                <p className="text-sm leading-relaxed bg-amber-500/10 rounded-lg px-2 py-1">⚠️ {renderInlineBold(seg.note)}</p>
              </Commentable>
            )}
          </section>
        );
      })}
      {content.summary && (
        <Section title="الخلاصة">
          <div className="space-y-1 text-sm">{blocks(content.summary, "الخلاصة")}</div>
        </Section>
      )}
      {content.pitfalls.length > 0 && (
        <Section title="أخطاء شائعة">
          {content.pitfalls.map((p, i) => (
            <Commentable key={i} text={p} notes={notes} where={`أخطاء شائعة — ${i + 1}`} onComment={onComment}>
              <p className="text-sm leading-relaxed">• {renderInlineBold(p)}</p>
            </Commentable>
          ))}
        </Section>
      )}
      {content.terms.length > 0 && (
        <Section title="المصطلحات">
          {content.terms.map((t, i) => (
            <Commentable key={i} text={`${t.term}: ${t.definition}`} notes={notes} where={`المصطلح «${t.term}»`} onComment={onComment}>
              <p className="text-sm leading-relaxed">
                <strong>{t.term}:</strong> <span className="text-[var(--text-muted)]">{t.definition}</span>
                {t.example && <span className="text-[var(--text-muted)]"> (مثال: {renderInlineBold(t.example)})</span>}
              </p>
            </Commentable>
          ))}
        </Section>
      )}
      {content.exercise && (
        <Section title={content.exercise.source || "التمرين"}>
          {content.exercise.items.map((it, i) => (
            <Commentable key={i} text={`${it.sentence} ${it.answer}`} notes={notes} where={`التمرين — ${i + 1}`} onComment={onComment}>
              <p className="text-sm leading-relaxed">
                <span className="font-classical font-bold">{it.sentence}</span>
                <br />
                <span className="text-[var(--text-muted)]">الحل: {renderInlineBold(it.answer)}</span>
              </p>
            </Commentable>
          ))}
        </Section>
      )}
      <BookQuestionsReview items={content.book_questions} notes={notes} onComment={onComment} />
      {content.source_note && <p className="text-[11px] text-[var(--text-muted)]">مصدر النص: {content.source_note}</p>}
    </>
  );
}

/* ------------------------------------------------------------------ notes */

function Composer({ target, onClose }: { target: ComposerTarget; onClose: () => void }) {
  const router = useRouter();
  const [quote, setQuote] = useState(target.quote);
  const [problem, setProblem] = useState("");
  const [fix, setFix] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSaving(true);
    setError(null);
    const body = [`[${target.where}]`, problem.trim(), fix.trim() ? `التصحيح المقترح: ${fix.trim()}` : ""]
      .filter(Boolean)
      .join("\n");
    try {
      const res = await fetch("/api/review/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicId: target.topicId, questionId: target.questionId, quote: quote.trim() || null, body }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? "تعذّر الحفظ");
        return;
      }
      onClose();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center">
      <div className="fixed inset-0 bg-black/40" onClick={onClose} />
      <div className="relative z-10 w-full sm:max-w-lg bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl border border-[var(--border-soft)] p-5 space-y-3 shadow-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm">ملاحظة — {target.where}</h2>
          <button type="button" aria-label="إغلاق" onClick={onClose} className="w-8 h-8 rounded-lg riwaq-pill flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
        {target.quote ? (
          <label className="block space-y-1">
            <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
              <Quote className="w-3 h-3" aria-hidden />
              النص المقصود (احذف منه ما لا يلزم)
            </span>
            <textarea
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              rows={Math.min(5, Math.max(2, Math.ceil(quote.length / 70)))}
              className="w-full rounded-lg px-3 py-2 text-xs leading-relaxed bg-amber-500/8 border border-amber-500/30"
            />
          </label>
        ) : null}
        <label className="block space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">ما الخطأ؟</span>
          <textarea
            value={problem}
            onChange={(e) => setProblem(e.target.value)}
            rows={3}
            autoFocus
            className="w-full riwaq-pill rounded-lg px-3 py-2 text-sm leading-relaxed"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-[11px] text-[var(--text-muted)]">التصحيح المقترح (اختياري)</span>
          <textarea value={fix} onChange={(e) => setFix(e.target.value)} rows={2} className="w-full riwaq-pill rounded-lg px-3 py-2 text-sm leading-relaxed" />
        </label>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-lg text-xs riwaq-pill cursor-pointer">
            إلغاء
          </button>
          <button
            type="button"
            disabled={saving || problem.trim().length < 2}
            onClick={submit}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: "#b45309" }}
          >
            {saving ? "جارٍ الإرسال…" : "إرسال الملاحظة"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NotesList({
  notes,
  topic,
  isStaff,
  currentUserName,
  onGeneral,
  onEdit,
}: {
  notes: ReviewNoteView[];
  topic: ReviewTopic;
  isStaff: boolean;
  currentUserName: string;
  onGeneral: () => void;
  onEdit?: (note: ReviewNoteView) => void;
}) {
  const sorted = [...notes].sort((a, b) => (a.status === b.status ? 0 : a.status === "open" ? -1 : 1));
  return (
    <section className="riwaq-card p-4 sm:p-6 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold">ملاحظات هذا الموضوع ({notes.length})</h3>
        <button type="button" onClick={onGeneral} className="text-xs font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer hover:underline">
          <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden />
          ملاحظة عامة
        </button>
      </div>
      {sorted.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">لا توجد ملاحظات على «{topic.title}».</p>
      ) : (
        <div className="space-y-2">
          {sorted.map((n) => (
            <NoteItem key={n.id} note={n} canDelete={isStaff || n.authorName === currentUserName} onEdit={onEdit} />
          ))}
        </div>
      )}
    </section>
  );
}

function NoteItem({ note, canDelete, onEdit }: { note: ReviewNoteView; canDelete: boolean; onEdit?: (n: ReviewNoteView) => void }) {
  const router = useRouter();
  const resolved = note.status === "resolved";

  async function patch(status: "open" | "resolved") {
    const res = await fetch(`/api/review/notes/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) router.refresh();
  }
  async function remove() {
    if (!confirm("حذف الملاحظة؟")) return;
    const res = await fetch(`/api/review/notes/${note.id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  return (
    <div id={`note-item-${note.id}`} className={`rounded-xl border p-3 space-y-1.5 text-sm scroll-mt-24 ${resolved ? "border-[var(--border-soft)] opacity-65" : "border-amber-500/40 bg-amber-500/5"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>
          {note.source === "student" ? "بلاغ طالب" : note.authorName ?? "مراجع"} · {new Date(note.createdAt).toLocaleDateString("ar")}
          {resolved ? " · عولجت" : ""}
        </span>
        <span className="flex items-center gap-3">
          {note.quote && (
            <button
              type="button"
              onClick={() => document.getElementById(`note-anchor-${note.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="hover:underline cursor-pointer"
            >
              اذهب للمكان
            </button>
          )}
          {onEdit && !resolved && (
            <button type="button" onClick={() => onEdit(note)} className="font-semibold text-[var(--gold-dark)] hover:underline cursor-pointer">
              صحّح
            </button>
          )}
          <button type="button" onClick={() => patch(resolved ? "open" : "resolved")} className="hover:underline cursor-pointer">
            {resolved ? "إعادة فتح" : "عولجت"}
          </button>
          {canDelete && (
            <button type="button" onClick={remove} className="text-red-600 hover:underline cursor-pointer">
              حذف
            </button>
          )}
        </span>
      </div>
      {note.quote && <p className="text-xs border-s-2 border-amber-500 ps-2 text-[var(--text-muted)] line-clamp-3">«{note.quote}»</p>}
      <p className="leading-relaxed whitespace-pre-wrap">{note.body}</p>
    </div>
  );
}

/** The book's own questions with our answers; used by both lesson layouts. */
function BookQuestionsReview({
  items,
  notes,
  onComment,
}: {
  items: StudyContent["book_questions"];
  notes: ReviewNoteView[];
  onComment: (t: { questionId: number | null; quote: string; where: string }) => void;
}) {
  if (items.length === 0) return null;
  return (
    <Section title="أسئلة الكتاب وأجوبتها">
      {items.map((bq, i) => (
        <Commentable key={i} text={`${bq.q} ${bq.a}`} notes={notes} where={`أسئلة الكتاب — ${i + 1}`} onComment={onComment}>
          <div className="space-y-1 text-sm leading-relaxed">
            <p className="font-bold">{bq.q}</p>
            <MarkdownContent content={bq.a} dir="rtl" />
          </div>
        </Commentable>
      ))}
    </Section>
  );
}
