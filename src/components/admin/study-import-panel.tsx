"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  Globe,
  GraduationCap,
  Trash2,
  Upload,
} from "lucide-react";
import {
  getRiwaqAiStudyPrompt,
  parseRiwaqStudyJson,
  SAMPLE_MANTIQ_STUDY_PACKAGE,
} from "@/lib/study-schema";
import {
  getQuestionTypeLabelLocalized,
  LOCALE_META,
  LOCALES,
  type Locale,
} from "@/lib/i18n";
import { useI18n } from "@/components/i18n-provider";

export interface AdminStudyChapterRow {
  id: number;
  language: Locale;
  title: string;
  pageStart: number | null;
  topicsCount: number;
  questionsCount: number;
}

export function StudyImportPanel({
  bookId,
  bookSlug,
  initialChapters,
  bookLevelQuestionsByLang,
}: {
  bookId: number;
  bookSlug: string;
  initialChapters: AdminStudyChapterRow[];
  bookLevelQuestionsByLang: Record<Locale, number>;
}) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [chapters, setChapters] = useState(initialChapters);
  const [targetLang, setTargetLang] = useState<Locale>("ar");
  const [jsonText, setJsonText] = useState("");
  const [mode, setMode] = useState<"append" | "replace">(
    initialChapters.some((c) => c.language === "ar") ? "append" : "replace"
  );
  const [busy, setBusy] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const langChapters = useMemo(
    () => chapters.filter((c) => c.language === targetLang),
    [chapters, targetLang]
  );

  const liveValidation = useMemo(() => {
    if (!jsonText.trim()) return null;
    return parseRiwaqStudyJson(jsonText);
  }, [jsonText]);

  async function copyAiPrompt() {
    try {
      await navigator.clipboard.writeText(getRiwaqAiStudyPrompt(targetLang));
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
        body: JSON.stringify({ jsonText, mode, language: targetLang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "تعذر الاستيراد" });
        return;
      }
      setFeedback({
        type: "ok",
        text: `[${LOCALE_META[targetLang].nativeName}] ${data.stats.chaptersAdded} ${t.study.chaptersWord} • ${data.stats.topicsAdded} ${t.study.topicsWord} • ${data.stats.questionsAdded} ${t.study.questionsAccusative}`,
      });
      setJsonText("");
      router.refresh();
      const addedPreview: AdminStudyChapterRow[] = liveValidation.data.chapters.map(
        (ch, idx) => ({
          id: Date.now() + idx,
          language: targetLang,
          title: ch.title,
          pageStart: ch.page_start ?? null,
          topicsCount: ch.topics.length,
          questionsCount:
            ch.exam_questions.length +
            ch.topics.reduce((acc, tp) => acc + tp.questions.length, 0),
        })
      );
      setChapters((prev) =>
        mode === "replace"
          ? [...prev.filter((c) => c.language !== targetLang), ...addedPreview]
          : [...prev, ...addedPreview]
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

  async function handleClearLanguage() {
    if (
      !confirm(
        `حذف جميع فصول ومواضيع وأسئلة «وضع الدراسة» للغة (${LOCALE_META[targetLang].nativeName}) فقط؟`
      )
    )
      return;
    const res = await fetch(
      `/api/admin/books/${bookId}/study-import?language=${targetLang}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setChapters((prev) => prev.filter((c) => c.language !== targetLang));
      setFeedback({
        type: "ok",
        text: `تم مسح محتوى وضع الدراسة للغة ${LOCALE_META[targetLang].nativeName}`,
      });
      router.refresh();
    }
  }

  const bookQuestionsForLang = bookLevelQuestionsByLang[targetLang] ?? 0;

  return (
    <section className="riwaq-card p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <GraduationCap className="w-5 h-5 text-[var(--gold)]" />
          <div>
            <h2 className="text-lg font-bold">
              {t.book.tabStudy} (JSON — AI)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t.admin.studyLanguageHint}
            </p>
          </div>
        </div>
      </div>

      {/* Study Language Selector Tabs */}
      <div className="riwaq-pill rounded-2xl p-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold text-[var(--text-muted)]">
          <Globe className="w-3.5 h-3.5 text-[var(--gold)]" />
          <span>{t.admin.studyLanguageLabel}</span>
        </span>
        {LOCALES.map((langCode) => {
          const count = chapters.filter((c) => c.language === langCode).length;
          const active = targetLang === langCode;
          return (
            <button
              key={langCode}
              type="button"
              onClick={() => {
                setTargetLang(langCode);
                setMode(count > 0 ? "append" : "replace");
                setFeedback(null);
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                active
                  ? "bg-[var(--gold)] text-white"
                  : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
              }`}
            >
              <span>{LOCALE_META[langCode].nativeName}</span>
              <span className="opacity-80">({count})</span>
            </button>
          );
        })}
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
              ? t.admin.copiedPrompt
              : `${t.admin.copyPromptForLang} (${LOCALE_META[targetLang].nativeName})`}
          </span>
        </button>

        <button
          type="button"
          onClick={downloadSampleJson}
          className="px-4 py-2 rounded-2xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <FileJson className="w-4 h-4 text-[var(--gold)]" />
          <span>{t.admin.downloadSampleJson}</span>
        </button>

        {langChapters.length > 0 && (
          <>
            <a
              href={`/api/admin/books/${bookId}/study-export?language=${targetLang}`}
              className="px-4 py-2 rounded-2xl text-xs font-semibold riwaq-pill hover:border-[var(--gold)] inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-[var(--gold)]" />
              <span>{t.admin.exportCurrentJson}</span>
            </a>
            <button
              type="button"
              onClick={handleClearLanguage}
              className="px-3.5 py-2 rounded-2xl text-xs font-semibold bg-red-500/10 text-red-600 hover:bg-red-500/20 cursor-pointer"
            >
              {t.admin.clearLanguageChapters}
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

      {/* Existing Imported Chapters for Selected Language */}
      {langChapters.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-bold text-[var(--gold-dark)]">
            {LOCALE_META[targetLang].nativeName}: {langChapters.length}{" "}
            {t.study.chaptersWord}
            {bookQuestionsForLang > 0 &&
              ` • +${bookQuestionsForLang} ${t.study.questionsPlural}`}
          </div>
          {langChapters.map((ch, idx) => (
            <div
              key={ch.id}
              className="riwaq-pill rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-bold text-sm">
                  {idx + 1}. {ch.title}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {ch.topicsCount} {t.study.topicsShort} • {ch.questionsCount}{" "}
                  {t.study.questionsPlural}
                  {ch.pageStart
                    ? ` • ${t.common.pageAbbr} ${ch.pageStart}`
                    : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteChapter(ch.id, ch.title)}
                className="w-8 h-8 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center cursor-pointer shrink-0"
                title={t.common.delete}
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
            <span>.json</span>
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setMode("append")}
              className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer transition ${
                mode === "append"
                  ? "bg-[var(--gold)] text-white"
                  : "riwaq-pill-soft text-[var(--text-muted)]"
              }`}
            >
              {locale === "en" ? "Append chapters" : locale === "fa" ? "افزودن فصل‌های جدید" : "إضافة / دمج فصول جديدة"}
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
              {locale === "en" ? "Replace this language" : locale === "fa" ? "جایگزینی کامل این زبان" : "استبدال هذه اللغة"}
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
          placeholder='Paste AI-generated riwaq-study-v1 JSON here (or pick a .json file above)...'
          className="w-full riwaq-pill-soft rounded-2xl p-3.5 text-xs font-mono focus:outline-none focus:border-[var(--gold)]"
        />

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
                    {liveValidation.summary.chaptersCount} {t.study.chaptersWord} •{" "}
                    {liveValidation.summary.topicsCount} {t.study.topicsWord} •{" "}
                    {liveValidation.summary.questionsCount} {t.study.questionsAccusative}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 opacity-90">
                  {(
                    Object.entries(liveValidation.summary.byType) as Array<
                      ["mcq" | "true_false" | "fill_blank" | "short_answer", number]
                    >
                  ).map(([qType, count]) => (
                    <span
                      key={qType}
                      className="px-2.5 py-0.5 rounded-full bg-white/60 dark:bg-black/25"
                    >
                      {getQuestionTypeLabelLocalized(qType, locale)}: {count}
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
            {t.common.preview} ↗
          </a>
          <button
            type="submit"
            disabled={busy || !liveValidation?.ok}
            className="px-6 py-2.5 rounded-2xl text-xs font-bold text-white cursor-pointer disabled:opacity-45 hover:opacity-95"
            style={{ backgroundColor: "var(--gold)" }}
          >
            {busy
              ? t.common.saving
              : `${LOCALE_META[targetLang].nativeName} — ${
                  mode === "append"
                    ? locale === "en"
                      ? "Import & Append"
                      : locale === "fa"
                      ? "وارد کردن و افزودن"
                      : "استيراد وإضافة"
                    : locale === "en"
                    ? "Import & Replace"
                    : locale === "fa"
                    ? "وارد کردن و جایگزینی"
                    : "استيراد واستبدال"
                }`}
          </button>
        </div>
      </form>
    </section>
  );
}
