"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X } from "lucide-react";
import type { ReviewNoteView, ReviewQuestion, ReviewTopic } from "@/lib/review-data";
import type { StudyContent } from "@/lib/study-content";

/* ------------------------------------------------------------------ shared */

const field = "w-full riwaq-pill rounded-lg px-3 py-2 text-sm leading-relaxed";

function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-stretch sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fixed inset-0 bg-black/40" onClick={onClose} />
      <div className="relative z-10 w-full sm:max-w-3xl sm:max-h-[92vh] bg-[var(--surface)] sm:rounded-3xl border border-[var(--border-soft)] shadow-2xl flex flex-col">
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-[var(--border-soft)]">
          <h2 className="font-bold text-sm">{title}</h2>
          <button type="button" aria-label="إغلاق" onClick={onClose} className="w-8 h-8 rounded-lg riwaq-pill flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>
        <div className="px-5 py-3 border-t border-[var(--border-soft)] pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">{children}</span>;
}

/** The open notes being fixed, shown on top of the editor with a "mark resolved" tick. */
function NotesToResolve({
  notes,
  checked,
  onToggle,
}: {
  notes: ReviewNoteView[];
  checked: Set<number>;
  onToggle: (id: number) => void;
}) {
  if (notes.length === 0) return null;
  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
      <div className="text-xs font-bold text-amber-800 dark:text-amber-300">الملاحظات المفتوحة ({notes.length})</div>
      {notes.map((n) => (
        <label key={n.id} className="flex items-start gap-2 text-xs cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={checked.has(n.id)} onChange={() => onToggle(n.id)} />
          <span className="space-y-1 min-w-0">
            {n.quote && <span className="block text-[var(--text-muted)] border-s-2 border-amber-500 ps-2 line-clamp-2">«{n.quote}»</span>}
            <span className="block whitespace-pre-wrap leading-relaxed">{n.body}</span>
          </span>
        </label>
      ))}
      <p className="text-[11px] text-[var(--text-muted)]">الملاحظات المؤشَّرة تُعلَّم «عولجت» عند الحفظ.</p>
    </div>
  );
}

function useResolveSet(notes: ReviewNoteView[]) {
  const [checked, setChecked] = useState<Set<number>>(() => new Set(notes.map((n) => n.id)));
  const toggle = (id: number) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return { checked, toggle };
}

function Footer({ saving, error, onCancel, onSave }: { saving: boolean; error: string | null; onCancel: () => void; onSave: () => void }) {
  return (
    <div className="space-y-2">
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--text-muted)]">بعد الحفظ يرجع الموضوع «لم يُراجَع» حتى يعتمده الأستاذ من جديد.</p>
        <div className="flex gap-2">
          <button type="button" onClick={onCancel} className="px-3 py-2 rounded-lg text-xs riwaq-pill cursor-pointer">
            إلغاء
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onSave}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
            style={{ backgroundColor: "var(--gold-dark)" }}
          >
            {saving ? "جارٍ الحفظ…" : "حفظ التعديل"}
          </button>
        </div>
      </div>
    </div>
  );
}

async function save(url: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (res.ok) return null;
  const d = await res.json().catch(() => ({}));
  return d.error ?? "تعذّر الحفظ";
}

/* ------------------------------------------------------------------ topic */

export function TopicEditor({ topic, notes, onClose }: { topic: ReviewTopic; notes: ReviewNoteView[]; onClose: () => void }) {
  const router = useRouter();
  const openNotes = notes.filter((n) => n.status === "open" && !n.questionId);
  const { checked, toggle } = useResolveSet(openNotes);
  const [title, setTitle] = useState(topic.title);
  const [originalText, setOriginalText] = useState(topic.originalText ?? "");
  const [summary, setSummary] = useState(topic.summary ?? "");
  const [explanation, setExplanation] = useState(topic.explanation);
  const [keyPoints, setKeyPoints] = useState<string[]>(topic.keyPoints);
  const [terms, setTerms] = useState(topic.terms);
  const [content, setContent] = useState<StudyContent | null>(topic.content);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSaving(true);
    setError(null);
    const err = await save(`/api/review/topics/${topic.id}/content`, {
      title,
      originalText: originalText.trim() || null,
      summary: summary.trim() || null,
      explanation,
      keyPoints: keyPoints.map((k) => k.trim()).filter(Boolean),
      terms: terms.map((t) => ({ term: t.term.trim(), definition: t.definition.trim() })).filter((t) => t.term && t.definition),
      resolveNoteIds: [...checked],
      // Lessons without segments keep their commentary in `explanation`; `content` only holds the book's questions.
      ...(content?.segments.length ? { content: { ...content, matn: originalText.trim() || null, matn_explanation: explanation } } : {}),
    });
    setSaving(false);
    if (err) return setError(err);
    onClose();
    router.refresh();
  }

  return (
    <Modal title="تعديل الموضوع" onClose={onClose} footer={<Footer saving={saving} error={error} onCancel={onClose} onSave={submit} />}>
      <NotesToResolve notes={openNotes} checked={checked} onToggle={toggle} />
      <label className="block">
        <Label>العنوان</Label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
      </label>
      <label className="block">
        <Label>المتن</Label>
        <textarea value={originalText} onChange={(e) => setOriginalText(e.target.value)} rows={4} className={`${field} font-classical text-base`} />
      </label>
      <label className="block">
        <Label>الخلاصة</Label>
        <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} className={field} />
      </label>
      <label className="block">
        <Label>الشرح (يدعم Markdown: **غامق**، - قائمة، سطر فارغ بين الفقرات)</Label>
        <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={content?.segments.length ? 6 : 16} className={`${field} leading-7`} />
      </label>

      {content && content.segments.length > 0 && (
        <div className="space-y-3">
          <Label>الفقرات (نص الكتاب ثم شرحه)</Label>
          {content.segments.map((seg, i) => {
            const set = (patch: Partial<StudyContent["segments"][number]>) =>
              setContent((c) => (c ? { ...c, segments: c.segments.map((x, j) => (j === i ? { ...x, ...patch } : x)) } : c));
            return (
              <div key={i} className="rounded-xl border border-[var(--border-soft)] p-3 space-y-2">
                <div className="text-[11px] font-bold text-[var(--gold-dark)]">الفقرة {i + 1}</div>
                <textarea value={seg.text} onChange={(e) => set({ text: e.target.value })} rows={4} className={`${field} font-classical text-base`} aria-label={`${seg.kind === "idea" ? "الفكرة" : "نص الكتاب"} — الفقرة ${i + 1}`} />
                <textarea value={seg.explanation} onChange={(e) => set({ explanation: e.target.value })} rows={8} className={`${field} leading-7`} aria-label={`شرح الفقرة ${i + 1}`} />
                <input value={seg.note ?? ""} onChange={(e) => set({ note: e.target.value || null })} placeholder="تنبيه (اختياري)" className={field} />
              </div>
            );
          })}
        </div>
      )}

      <div>
        <Label>النقاط الرئيسية</Label>
        <div className="space-y-1.5">
          {keyPoints.map((kp, i) => (
            <div key={i} className="flex gap-1.5">
              <textarea
                value={kp}
                rows={2}
                onChange={(e) => setKeyPoints((arr) => arr.map((v, j) => (j === i ? e.target.value : v)))}
                className={field}
              />
              <button type="button" aria-label="حذف النقطة" onClick={() => setKeyPoints((arr) => arr.filter((_, j) => j !== i))} className="shrink-0 w-9 rounded-lg riwaq-pill flex items-center justify-center text-red-600 cursor-pointer">
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setKeyPoints((arr) => [...arr, ""])} className="text-xs text-[var(--gold-dark)] inline-flex items-center gap-1 cursor-pointer hover:underline">
            <Plus className="w-3.5 h-3.5" aria-hidden /> إضافة نقطة
          </button>
        </div>
      </div>

      <div>
        <Label>المصطلحات</Label>
        <div className="space-y-1.5">
          {terms.map((t, i) => (
            <div key={i} className="flex gap-1.5 items-start">
              <input
                value={t.term}
                placeholder="المصطلح"
                onChange={(e) => setTerms((arr) => arr.map((v, j) => (j === i ? { ...v, term: e.target.value } : v)))}
                className={`${field} w-1/3`}
              />
              <textarea
                value={t.definition}
                placeholder="التعريف"
                rows={2}
                onChange={(e) => setTerms((arr) => arr.map((v, j) => (j === i ? { ...v, definition: e.target.value } : v)))}
                className={field}
              />
              <button type="button" aria-label="حذف المصطلح" onClick={() => setTerms((arr) => arr.filter((_, j) => j !== i))} className="shrink-0 w-9 h-9 rounded-lg riwaq-pill flex items-center justify-center text-red-600 cursor-pointer">
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setTerms((arr) => [...arr, { term: "", definition: "" }])} className="text-xs text-[var(--gold-dark)] inline-flex items-center gap-1 cursor-pointer hover:underline">
            <Plus className="w-3.5 h-3.5" aria-hidden /> إضافة مصطلح
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ question */

const splitLines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);

export function QuestionEditor({ question, notes, label, onClose }: { question: ReviewQuestion; notes: ReviewNoteView[]; label: string; onClose: () => void }) {
  const router = useRouter();
  const openNotes = notes.filter((n) => n.status === "open" && n.questionId === question.id);
  const { checked, toggle } = useResolveSet(openNotes);
  const p = question.payload as Record<string, unknown>;
  const [text, setText] = useState(question.question);
  const [difficulty, setDifficulty] = useState(question.difficulty);
  const [explanation, setExplanation] = useState(question.explanation ?? "");
  const [options, setOptions] = useState<string[]>(Array.isArray(p.options) ? (p.options as string[]) : []);
  const [correctIndex, setCorrectIndex] = useState<number>(typeof p.correctIndex === "number" ? p.correctIndex : 0);
  const [correctAnswer, setCorrectAnswer] = useState<boolean>(p.correctAnswer === true);
  const [blanks, setBlanks] = useState<string[]>(Array.isArray(p.blanks) ? (p.blanks as string[][]).map((b) => b.join(" / ")) : []);
  const [accepted, setAccepted] = useState<string>(Array.isArray(p.acceptedAnswers) ? (p.acceptedAnswers as string[]).join("\n") : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function payload() {
    if (question.type === "mcq") return { options: options.map((o) => o.trim()), correctIndex };
    if (question.type === "true_false") return { correctAnswer };
    if (question.type === "fill_blank") return { blanks: blanks.map((b) => b.split("/").map((x) => x.trim()).filter(Boolean)) };
    return { acceptedAnswers: splitLines(accepted) };
  }

  async function submit() {
    setSaving(true);
    setError(null);
    const err = await save(`/api/review/questions/${question.id}`, {
      question: text,
      difficulty,
      explanation: explanation.trim() || null,
      payload: payload(),
      resolveNoteIds: [...checked],
    });
    setSaving(false);
    if (err) return setError(err);
    onClose();
    router.refresh();
  }

  return (
    <Modal title={`تعديل ${label}`} onClose={onClose} footer={<Footer saving={saving} error={error} onCancel={onClose} onSave={submit} />}>
      <NotesToResolve notes={openNotes} checked={checked} onToggle={toggle} />
      <label className="block">
        <Label>نص السؤال</Label>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className={field} />
      </label>

      {question.type === "mcq" && (
        <fieldset>
          <Label>الخيارات (اختر الصحيح)</Label>
          <div className="space-y-1.5">
            {options.map((o, i) => (
              <div key={i} className="flex gap-1.5 items-center">
                <input
                  type="radio"
                  name="correct"
                  aria-label={`الخيار ${i + 1} هو الصحيح`}
                  checked={correctIndex === i}
                  onChange={() => setCorrectIndex(i)}
                />
                <input value={o} onChange={(e) => setOptions((arr) => arr.map((v, j) => (j === i ? e.target.value : v)))} className={field} />
                <button
                  type="button"
                  aria-label="حذف الخيار"
                  disabled={options.length <= 2}
                  onClick={() => {
                    setOptions((arr) => arr.filter((_, j) => j !== i));
                    setCorrectIndex((c) => (c === i ? 0 : c > i ? c - 1 : c));
                  }}
                  className="shrink-0 w-9 h-9 rounded-lg riwaq-pill flex items-center justify-center text-red-600 cursor-pointer disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" aria-hidden />
                </button>
              </div>
            ))}
            {options.length < 8 && (
              <button type="button" onClick={() => setOptions((arr) => [...arr, ""])} className="text-xs text-[var(--gold-dark)] inline-flex items-center gap-1 cursor-pointer hover:underline">
                <Plus className="w-3.5 h-3.5" aria-hidden /> إضافة خيار
              </button>
            )}
          </div>
        </fieldset>
      )}

      {question.type === "true_false" && (
        <fieldset>
          <Label>الجواب الصحيح</Label>
          <div className="flex gap-4 text-sm">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" name="tf" checked={correctAnswer} onChange={() => setCorrectAnswer(true)} /> صح
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="radio" name="tf" checked={!correctAnswer} onChange={() => setCorrectAnswer(false)} /> خطأ
            </label>
          </div>
        </fieldset>
      )}

      {question.type === "fill_blank" && (
        <div>
          <Label>أجوبة الفراغات (لكل فراغ سطر، والأجوبة البديلة يفصلها /)</Label>
          <div className="space-y-1.5">
            {blanks.map((b, i) => (
              <div key={i} className="flex gap-1.5 items-center">
                <span className="text-xs text-[var(--text-muted)] w-14 shrink-0">فراغ {i + 1}</span>
                <input value={b} onChange={(e) => setBlanks((arr) => arr.map((v, j) => (j === i ? e.target.value : v)))} className={field} />
              </div>
            ))}
          </div>
        </div>
      )}

      {question.type === "short_answer" && (
        <label className="block">
          <Label>الأجوبة المقبولة (كل جواب بسطر)</Label>
          <textarea value={accepted} onChange={(e) => setAccepted(e.target.value)} rows={4} className={field} />
        </label>
      )}

      <label className="block">
        <Label>التعليل</Label>
        <textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={3} className={field} />
      </label>

      <label className="block">
        <Label>الصعوبة</Label>
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={`${field} w-auto`}>
          <option value="easy">سهل</option>
          <option value="medium">متوسط</option>
          <option value="hard">صعب</option>
        </select>
      </label>
    </Modal>
  );
}
