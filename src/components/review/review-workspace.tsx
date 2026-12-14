"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  FileText,
  Flag,
  MessageSquare,
  X,
} from "lucide-react";
import { MarkdownContent } from "@/components/markdown-content";
import type {
  BookReviewData,
  ReviewNoteView,
  ReviewQuestion,
  ReviewTopic,
} from "@/lib/review-data";
import type { ReviewStatus } from "@/lib/review";

const TYPE_LABEL: Record<string, string> = {
  mcq: "اختيار من متعدد",
  true_false: "صح أو خطأ",
  fill_blank: "أكمل الفراغ",
  short_answer: "إجابة قصيرة",
};

const STATUS_META: Record<ReviewStatus, { label: string; className: string }> = {
  pending: { label: "لم يُراجَع", className: "text-[var(--text-muted)]" },
  needs_fix: { label: "يحتاج تصحيح", className: "text-amber-700 dark:text-amber-300" },
  approved: { label: "معتمد", className: "text-emerald-700 dark:text-emerald-300" },
};

function StatusIcon({ status, className = "w-4 h-4" }: { status: ReviewStatus; className?: string }) {
  if (status === "approved") return <CheckCircle2 className={`${className} text-emerald-600`} aria-label="معتمد" />;
  if (status === "needs_fix") return <AlertTriangle className={`${className} text-amber-600`} aria-label="يحتاج تصحيح" />;
  return <Circle className={`${className} text-[var(--text-muted)]`} aria-label="لم يُراجَع" />;
}

export function ReviewWorkspace({
  data,
  initialTopicId,
  currentUserName,
  isStaff,
}: {
  data: BookReviewData;
  initialTopicId: number | null;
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

  const topic = allTopics.find((t) => t.id === topicId) ?? null;
  const topicIndex = topic ? allTopics.findIndex((t) => t.id === topic.id) : -1;
  const chapter = topic ? data.chapters.find((c) => c.topics.some((t) => t.id === topic.id)) ?? null : null;
  const isLastInChapter = Boolean(chapter && topic && chapter.topics[chapter.topics.length - 1]?.id === topic.id);
  const approvedCount = allTopics.filter((t) => t.reviewStatus === "approved").length;
  const pct = allTopics.length ? Math.round((approvedCount / allTopics.length) * 100) : 0;
  const topicNotes = data.notes.filter((n) => n.topicId === topicId);

  const volume =
    data.volumes.find((v) => v.volumeNumber === (chapter?.volumeNumber ?? 1) && v.pdfUrl) ??
    data.volumes.find((v) => v.pdfUrl) ??
    null;
  const pdfSrc = volume?.pdfUrl
    ? `${volume.pdfUrl}${topic?.pageStart ? `#page=${topic.pageStart}` : ""}`
    : null;

  function selectTopic(id: number) {
    setTopicId(id);
    setListOpen(false);
    // Router navigation (not history.replaceState) so it also brings fresh review data.
    router.replace(`?topic=${id}`, { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function setStatus(status: ReviewStatus, goNext: boolean) {
    if (!topic) return;
    setBusy(true);
    try {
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
      if (goNext && topicIndex >= 0 && topicIndex < allTopics.length - 1) {
        selectTopic(allTopics[topicIndex + 1].id);
      } else {
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6">
      {/* Book bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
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
            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: "var(--gold)" }} />
          </div>
          <button
            type="button"
            onClick={() => setListOpen(true)}
            className="lg:hidden px-3 py-1.5 rounded-lg riwaq-pill cursor-pointer"
          >
            المواضيع
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Topic list */}
        <aside
          className={`${
            listOpen ? "fixed inset-0 z-50 bg-[var(--surface)] p-4 overflow-y-auto" : "hidden"
          } lg:block lg:static lg:z-auto lg:bg-transparent lg:p-0 lg:col-span-3 lg:sticky lg:top-20`}
        >
          <div className="lg:bg-[var(--surface)] lg:border lg:border-[var(--border-soft)] lg:rounded-3xl lg:p-3 space-y-3 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
            <div className="flex items-center justify-between lg:hidden">
              <span className="font-bold text-sm">المواضيع</span>
              <button type="button" aria-label="إغلاق" onClick={() => setListOpen(false)} className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>
            {data.chapters.map((ch, ci) => (
              <div key={ch.id} className="space-y-0.5">
                <div className="px-2 py-1 text-xs font-bold text-[var(--text-main)]">
                  {ci + 1}. {ch.title}
                </div>
                <ul>
                  {ch.topics.map((t) => {
                    const openNotes = data.notes.filter((n) => n.topicId === t.id && n.status === "open").length;
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => selectTopic(t.id)}
                          aria-current={t.id === topicId ? "true" : undefined}
                          className={`w-full text-start rounded-lg px-2 py-2 text-xs flex items-center gap-2 cursor-pointer ${
                            t.id === topicId
                              ? "bg-[var(--gold-soft)] text-[var(--gold-dark)] font-semibold"
                              : "hover:bg-[var(--pill-soft)]"
                          }`}
                        >
                          <StatusIcon status={t.reviewStatus} className="w-3.5 h-3.5 shrink-0" />
                          <span className="flex-1 min-w-0 truncate">{t.title}</span>
                          {openNotes > 0 && (
                            <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] text-amber-700 dark:text-amber-300">
                              <MessageSquare className="w-3 h-3" aria-hidden />
                              {openNotes}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </aside>

        {/* Topic under review */}
        {topic ? (
          <div className={`${showPdf ? "lg:col-span-5" : "lg:col-span-9"} space-y-4 pb-28`}>
            <article className="riwaq-card p-4 sm:p-6 space-y-5">
              <header className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">{chapter?.title}</span>
                  <span className={`inline-flex items-center gap-1 font-semibold ${STATUS_META[topic.reviewStatus].className}`}>
                    <StatusIcon status={topic.reviewStatus} className="w-3.5 h-3.5" />
                    {STATUS_META[topic.reviewStatus].label}
                    {topic.reviewedByName && topic.reviewStatus !== "pending" ? ` — ${topic.reviewedByName}` : ""}
                  </span>
                </div>
                <h2 className="text-xl font-bold leading-snug">{topic.title}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {topic.pageStart && (
                    <span className="text-[var(--text-muted)]">
                      الصفحات {topic.pageStart}
                      {topic.pageEnd && topic.pageEnd !== topic.pageStart ? `–${topic.pageEnd}` : ""}
                    </span>
                  )}
                  {pdfSrc && (
                    <button
                      type="button"
                      onClick={() => setShowPdf((s) => !s)}
                      className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg riwaq-pill cursor-pointer hover:border-[var(--gold)]"
                    >
                      <FileText className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
                      {showPdf ? "إخفاء الكتاب" : "عرض صفحات الكتاب جنب الشرح"}
                    </button>
                  )}
                  {pdfSrc && (
                    <a
                      href={pdfSrc}
                      target="_blank"
                      rel="noreferrer"
                      className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 rounded-lg riwaq-pill"
                    >
                      <FileText className="w-3.5 h-3.5 text-[var(--gold)]" aria-hidden />
                      فتح الصفحات في الكتاب
                    </a>
                  )}
                </div>
              </header>

              {topic.originalText && (
                <blockquote className="rounded-xl px-4 py-3 border-s-4 text-start" style={{ backgroundColor: "var(--gold-soft)", borderColor: "var(--gold)" }}>
                  <div className="text-[11px] font-semibold text-[var(--gold-dark)]">المتن</div>
                  <p className="font-classical text-lg leading-loose">«{topic.originalText}»</p>
                </blockquote>
              )}

              {topic.summary && <p className="text-sm text-[var(--text-muted)] leading-relaxed">{topic.summary}</p>}

              <section className="space-y-2">
                <h3 className="text-xs font-bold text-[var(--gold-dark)]">الشرح</h3>
                <div className="text-[15px] leading-8">
                  <MarkdownContent content={topic.explanation} dir="rtl" />
                </div>
              </section>

              {topic.keyPoints.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[var(--gold-dark)]">النقاط الرئيسية</h3>
                  <ul className="space-y-1.5 text-sm leading-relaxed list-disc ps-5">
                    {topic.keyPoints.map((kp, i) => (
                      <li key={i}>{kp}</li>
                    ))}
                  </ul>
                </section>
              )}

              {topic.terms.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-bold text-[var(--gold-dark)]">المصطلحات</h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                    {topic.terms.map((t, i) => (
                      <div key={i}>
                        <dt className="text-sm font-bold">{t.term}</dt>
                        <dd className="text-xs text-[var(--text-muted)] leading-relaxed">{t.definition}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              <NoteForm topicId={topic.id} label="ملاحظة على الشرح" />
            </article>

            {/* Questions */}
            <QuestionsBlock
              title={`أسئلة الموضوع (${topic.questions.length})`}
              questions={topic.questions}
              topicId={topic.id}
              notes={topicNotes}
            />
            {isLastInChapter && chapter && chapter.examQuestions.length > 0 && (
              <QuestionsBlock
                title={`أسئلة امتحان الفصل (${chapter.examQuestions.length})`}
                questions={chapter.examQuestions}
                topicId={topic.id}
                notes={topicNotes}
              />
            )}

            {/* Notes on this topic */}
            <NotesList notes={topicNotes.filter((n) => !n.questionId)} isStaff={isStaff} currentUserName={currentUserName} />
          </div>
        ) : (
          <div className="lg:col-span-9 riwaq-card p-8 text-center text-sm text-[var(--text-muted)]">
            لا توجد مواضيع لهذا الكتاب.
          </div>
        )}

        {/* Book pages next to the explanation */}
        {topic && showPdf && pdfSrc && (
          <div className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20">
            <iframe
              key={pdfSrc}
              src={pdfSrc}
              title={`صفحات ${data.book.title}`}
              className="w-full h-[calc(100vh-7rem)] rounded-2xl border border-[var(--border-soft)] bg-white"
            />
          </div>
        )}
      </div>

      {/* Decision bar */}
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
              {topic.reviewStatus !== "needs_fix" && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStatus("needs_fix", false)}
                  className="px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold riwaq-pill text-amber-700 dark:text-amber-300 disabled:opacity-50 cursor-pointer"
                >
                  يحتاج تصحيح
                </button>
              )}
              {topic.reviewStatus === "approved" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setStatus("pending", false)}
                  className="px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold riwaq-pill disabled:opacity-50 cursor-pointer"
                >
                  إلغاء الاعتماد
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || topicNotes.some((n) => n.status === "open")}
                  title={
                    topicNotes.some((n) => n.status === "open")
                      ? "لا يمكن الاعتماد وفيه ملاحظات مفتوحة"
                      : undefined
                  }
                  onClick={() => setStatus("approved", true)}
                  className="px-4 sm:px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: "#15803d" }}
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden />
                  اعتماد الموضوع
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function answerSummary(q: ReviewQuestion): React.ReactNode {
  const p = q.payload as Record<string, unknown>;
  if (q.type === "mcq" && Array.isArray(p.options)) {
    const correct = p.correctIndex as number;
    return (
      <ol className="space-y-1 list-[arabic-indic] ps-5">
        {(p.options as string[]).map((o, i) => (
          <li key={i} className={i === correct ? "font-semibold text-emerald-700 dark:text-emerald-300" : ""}>
            {o}
            {i === correct ? " ✓" : ""}
          </li>
        ))}
      </ol>
    );
  }
  if (q.type === "true_false") {
    return <span className="font-semibold text-emerald-700 dark:text-emerald-300">الجواب: {p.correctAnswer ? "صح" : "خطأ"}</span>;
  }
  if (q.type === "fill_blank" && Array.isArray(p.blanks)) {
    return (
      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
        الفراغات: {(p.blanks as string[][]).map((b) => b.join(" / ")).join(" ، ")}
      </span>
    );
  }
  if (Array.isArray(p.acceptedAnswers)) {
    return (
      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
        الأجوبة المقبولة: {(p.acceptedAnswers as string[]).join(" / ")}
      </span>
    );
  }
  return null;
}

function QuestionsBlock({
  title,
  questions,
  topicId,
  notes,
}: {
  title: string;
  questions: ReviewQuestion[];
  topicId: number;
  notes: ReviewNoteView[];
}) {
  if (questions.length === 0) return null;
  return (
    <section className="riwaq-card p-4 sm:p-6 space-y-3">
      <h3 className="text-sm font-bold">{title}</h3>
      <ol className="space-y-4">
        {questions.map((q, i) => {
          const qNotes = notes.filter((n) => n.questionId === q.id);
          return (
            <li key={q.id} className="space-y-2 pb-4 border-b border-[var(--border-soft)] last:border-0 last:pb-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold leading-relaxed">
                  {i + 1}. {q.question}
                </p>
                <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{TYPE_LABEL[q.type] ?? q.type}</span>
              </div>
              <div className="text-sm leading-relaxed">{answerSummary(q)}</div>
              {q.explanation && <p className="text-xs text-[var(--text-muted)] leading-relaxed">التعليل: {q.explanation}</p>}
              {qNotes.map((n) => (
                <NoteItem key={n.id} note={n} compact />
              ))}
              <NoteForm topicId={topicId} questionId={q.id} label="أبلغ عن خطأ بالسؤال" small />
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function NoteForm({
  topicId,
  questionId,
  label,
  small = false,
}: {
  topicId: number;
  questionId?: number;
  label: string;
  small?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [quote, setQuote] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1.5 cursor-pointer text-amber-700 dark:text-amber-300 hover:underline ${
          small ? "text-[11px]" : "text-xs font-semibold"
        }`}
      >
        <Flag className="w-3.5 h-3.5" aria-hidden />
        {label}
      </button>
    );
  }

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/review/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicId, questionId: questionId ?? null, quote: quote || null, body }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error ?? "تعذّر الحفظ");
        return;
      }
      setOpen(false);
      setQuote("");
      setBody("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
      {!questionId && (
        <input
          value={quote}
          onChange={(e) => setQuote(e.target.value)}
          placeholder="النص المقصود من الشرح (اختياري — انسخه والصقه هنا)"
          className="w-full riwaq-pill rounded-lg px-3 py-2 text-xs"
        />
      )}
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={3}
        autoFocus
        placeholder="ما الخطأ؟ وما الصحيح؟"
        className="w-full riwaq-pill rounded-lg px-3 py-2 text-sm leading-relaxed"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 rounded-lg text-xs riwaq-pill cursor-pointer">
          إلغاء
        </button>
        <button
          type="button"
          disabled={saving || body.trim().length < 2}
          onClick={submit}
          className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: "var(--navy)" }}
        >
          {saving ? "جارٍ الإرسال…" : "إرسال الملاحظة"}
        </button>
      </div>
    </div>
  );
}

function NotesList({
  notes,
  isStaff,
  currentUserName,
}: {
  notes: ReviewNoteView[];
  isStaff: boolean;
  currentUserName: string;
}) {
  if (notes.length === 0) return null;
  return (
    <section className="riwaq-card p-4 sm:p-6 space-y-3">
      <h3 className="text-sm font-bold">ملاحظات على الشرح ({notes.length})</h3>
      <div className="space-y-2">
        {notes.map((n) => (
          <NoteItem key={n.id} note={n} canDelete={isStaff || n.authorName === currentUserName} />
        ))}
      </div>
    </section>
  );
}

function NoteItem({
  note,
  compact = false,
  canDelete = true,
}: {
  note: ReviewNoteView;
  compact?: boolean;
  canDelete?: boolean;
}) {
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
    <div
      className={`rounded-xl border p-3 space-y-1.5 text-sm ${
        resolved ? "border-[var(--border-soft)] opacity-70" : "border-amber-500/40 bg-amber-500/5"
      } ${compact ? "text-xs" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>
          {note.source === "student" ? "بلاغ طالب" : note.authorName ?? "مراجع"} ·{" "}
          {new Date(note.createdAt).toLocaleDateString("ar")}
          {resolved ? " · تمّت المعالجة" : ""}
        </span>
        <span className="flex items-center gap-2">
          <button type="button" onClick={() => patch(resolved ? "open" : "resolved")} className="hover:underline cursor-pointer">
            {resolved ? "إعادة فتح" : "تمّت المعالجة"}
          </button>
          {canDelete && (
            <button type="button" onClick={remove} className="text-red-600 hover:underline cursor-pointer">
              حذف
            </button>
          )}
        </span>
      </div>
      {note.quote && <p className="text-xs border-s-2 border-amber-500 ps-2 text-[var(--text-muted)]">«{note.quote}»</p>}
      <p className="leading-relaxed whitespace-pre-wrap">{note.body}</p>
    </div>
  );
}
