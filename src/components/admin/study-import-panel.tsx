"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  GraduationCap,
  Trash2,
  Upload,
} from "lucide-react";
import {
  parseRiwaqStudyJson,
  QUESTION_TYPE_LABELS,
  RIWAQ_AI_STUDY_PROMPT,
  SAMPLE_MANTIQ_STUDY_PACKAGE,
} from "@/lib/study-schema";

export interface AdminStudyChapterRow {
  id: number;
  title: string;
  pageStart: number | null;
  topicsCount: number;
  questionsCount: number;
}

export function StudyImportPanel({
  bookId,
  bookSlug,
  initialChapters,
  bookLevelQuestionsCount,
}: {
  bookId: number;
  bookSlug: string;
  initialChapters: AdminStudyChapterRow[];
  bookLevelQuestionsCount: number;
}) {
  const router = useRouter();
  const [chapters, setChapters] = useState(initialChapters);
  const [jsonText, setJsonText] = useState("");
  const [mode, setMode] = useState<"append" | "replace">(
    initialChapters.length > 0 ? "append" : "replace"
  );
  const [busy, setBusy] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const liveValidation = useMemo(() => {
    if (!jsonText.trim()) return null;
    return parseRiwaqStudyJson(jsonText);
  }, [jsonText]);

  async function copyAiPrompt() {
    try {
      await navigator.clipboard.writeText(RIWAQ_AI_STUDY_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setFeedback({ type: "err", text: "تعذر النسخ التلقائي" });
    }
  }

  function downloadSampleJson() {
    const blob = new Blob(
      [JSON.stringify(SAMPLE_MANTIQ_STUDY_PACKAGE, null, 2)],
      { type: "application/json;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "riwaq-study-sample-v1.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setJsonText(reader.result);
        setFeedback(null);
      }
    };
    reader.readAsText(file, "utf-8");
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!liveValidation?.ok) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/books/${bookId}/study-import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonText, mode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "تعذر الاستيراد" });
        return;
      }
      setFeedback({
        type: "ok",
        text: `تم استيراد ${data.stats.chaptersAdded} فصول، ${data.stats.topicsAdded} موضوعاً، و${data.stats.questionsAdded} سؤالاً بنجاح!`,
      });
      setJsonText("");
      router.refresh();
      // Optimistically show imported chapters in list
      const addedPreview: AdminStudyChapterRow[] = liveValidation.data.chapters.map(
        (ch, idx) => ({
          id: Date.now() + idx,
          title: ch.title,
          pageStart: ch.page_start ?? null,
          topicsCount: ch.topics.length,
          questionsCount:
            ch.exam_questions.length +
            ch.topics.reduce((acc, t) => acc + t.questions.length, 0),
        })
      );
      setChapters((prev) =>
        mode === "replace" ? addedPreview : [...prev, ...addedPreview]
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteChapter(chapterId: number, title: string) {
    if (!confirm(`حذف فصل «${title}» وجميع مواضيعه وأسئلته؟`)) return;
    const res = await fetch(`/api/admin/study-chapters/${chapterId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setChapters((prev) => prev.filter((c) => c.id !== chapterId));
      router.refresh();
    }
  }

  async function handleClearAll() {
    if (
      !confirm(
        "حذف جميع فصول ومواضيع وأسئلة «وضع الدراسة» لهذا الكتاب بالكامل؟"
      )
    )
      return;
    const res = await fetch(`/api/admin/books/${bookId}/study-import`, {
      method: "DELETE",
    });
    if (res.ok) {
      setChapters([]);
      setFeedback({ type: "ok", text: "تم مسح محتوى وضع الدراسة للكتاب" });
      router.refresh();
    }
  }

  return (
    <section className="riwaq-card p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <GraduationCap className="w-5 h-5 text-[var(--gold)]" />
          <div>
            <h2 className="text-lg font-bold">
              وضع الدراسة: الفهرست والشروحات والأسئلة (استيراد JSON من الذكاء الاصطناعي)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              انسخ البرومبت الجاهز، أرسله مع الـ PDF للذكاء الاصطناعي، ثم ارفع ملف JSON الناتج هنا (كاملاً أو فصلاً بفصل).
            </p>
          </div>
        </div>
      </div>

      {/* Quick Utility Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={copyAiPrompt}
          className="px-4 py-2 rounded-2xl text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95"
          style={{ backgroundColor: "var(--navy)" }}
        >
          {copiedPrompt ? (
            <CheckCircle2 className="w-4 h-4 text-[#DFD0A8]" />
          ) : (
            <Copy className="w-4 h-4 text-[#DFD0A8]" />
          )}
          <span>
            {copiedPrompt
              ? "تم نسخ برومبت الذكاء الاصطناعي!"
              : "نسخ برومبت الذكاء الاصطناعي الجاهز"}
          </span>
        </button>

        <button
          type="button"
          onClick={downloadSampleJson}
          className="px-4 py-2 rounded-2xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileJson className="w-4 h-4 text-[var(--gold)]" />
          <span>تحميل ملف JSON نموذجي</span>
        </button>

        {chapters.length > 0 && (
          <>
            <a
              href={`/api/admin/books/${bookId}/study-export`}
              className="px-4 py-2 rounded-2xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-[var(--gold)]" />
              <span>تصدير المحتوى الحالي (.json)</span>
            </a>
            <button
              type="button"
              onClick={handleClearAll}
              className="px-3.5 py-2 rounded-2xl text-xs font-semibold bg-red-500/10 text-red-600 hover:bg-red-500/20 cursor-pointer"
            >
              مسح كل الفصول
            </button>
          </>
        )}
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-medium border ${
            feedback.type === "ok"
              ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
              : "bg-red-500/10 text-red-600 border-red-500/20"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Existing Imported Chapters */}
      {chapters.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--gold-dark)]">
            الفصول المستوردة حالياً ({chapters.length})
            {bookLevelQuestionsCount > 0 &&
              ` • + ${bookLevelQuestionsCount} أسئلة خاصة بالامتحان الشامل للكتاب`}
          </div>
          {chapters.map((ch, idx) => (
            <div
              key={ch.id}
              className="riwaq-pill rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-sm">
                  {idx + 1}. {ch.title}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {ch.topicsCount} مواضيع • {ch.questionsCount} أسئلة
                  {ch.pageStart ? ` • يبدأ ص ${ch.pageStart}` : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteChapter(ch.id, ch.title)}
                className="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center cursor-pointer shrink-0"
                title="حذف الفصل"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Import Form */}
      <form
        onSubmit={handleImport}
        className="riwaq-pill rounded-3xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="px-4 py-2 rounded-xl text-xs font-semibold riwaq-pill-soft hover:border-[var(--gold)] cursor-pointer inline-flex items-center gap-2">
            <Upload className="w-4 h-4 text-[var(--gold)]" />
            <span>اختيار ملف .json من جهازك</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-[var(--text-muted)]">وضع الاستيراد:</span>
            <button
              type="button"
              onClick={() => setMode("append")}
              className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer transition ${
                mode === "append"
                  ? "bg-[var(--gold)] text-white"
                  : "riwaq-pill-soft text-[var(--text-muted)]"
              }`}
            >
              إضافة / دمج فصول جديدة
            </button>
            <button
              type="button"
              onClick={() => setMode("replace")}
              className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer transition ${
                mode === "replace"
                  ? "bg-[var(--navy)] text-white"
                  : "riwaq-pill-soft text-[var(--text-muted)]"
              }`}
            >
              استبدال كامل
            </button>
          </div>
        </div>

        <textarea
          rows={7}
          dir="ltr"
          value={jsonText}
          onChange={(e) => {
            setJsonText(e.target.value);
            setFeedback(null);
          }}
          placeholder='الصق كود JSON من الذكاء الاصطناعي هنا مباشرة (أو اختر ملف .json أعلاه)...'
          className="w-full riwaq-pill-soft rounded-2xl p-3.5 text-xs font-mono focus:outline-none focus:border-[var(--gold)]"
        />

        {/* Real-time Validation Preview */}
        {liveValidation && (
          <div
            className={`rounded-2xl p-3.5 text-xs border ${
              liveValidation.ok
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                : "bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300"
            }`}
          >
            {liveValidation.ok ? (
              <div className="space-y-1.5">
                <div className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    الملف صالح وجاهز للاستيراد: {liveValidation.summary.chaptersCount} فصول •{" "}
                    {liveValidation.summary.topicsCount} موضوعاً •{" "}
                    {liveValidation.summary.questionsCount} سؤالاً
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 opacity-90">
                  {(
                    Object.entries(liveValidation.summary.byType) as Array<
                      [keyof typeof QUESTION_TYPE_LABELS, number]
                    >
                  ).map(([t, count]) => (
                    <span
                      key={t}
                      className="px-2.5 py-0.5 rounded-full bg-white/60 dark:bg-black/25"
                    >
                      {QUESTION_TYPE_LABELS[t]}: {count}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="font-semibold">{liveValidation.error}</div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <a
            href={`/books/${bookSlug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[var(--gold-dark)] hover:underline"
          >
            معاينة وضع الدراسة في صفحة الكتاب ↗
          </a>
          <button
            type="submit"
            disabled={busy || !liveValidation?.ok}
            className="px-6 py-2.5 rounded-2xl text-xs font-bold text-white cursor-pointer disabled:opacity-45 hover:opacity-95"
            style={{ backgroundColor: "var(--gold)" }}
          >
            {busy
              ? "جاري الاستيراد..."
              : mode === "append"
              ? "استيراد وإضافة الفصول"
              : "استيراد واستبدال المحتوى"}
          </button>
        </div>
      </form>
    </section>
  );
}
