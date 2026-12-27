"use client";

import { useMemo } from "react";
import { AlertTriangle, BookOpenText, ChevronDown, ClipboardList, Headphones, Lightbulb, Sparkles } from "lucide-react";
import { MarkdownContent, renderInlineBold } from "./markdown-content";
import { useI18n } from "./i18n-provider";
import { AyahText, RecitationHint, RecitationProvider } from "./recitation";
import type { StudyContent } from "@/lib/study-content";

/** Colours the {marked} letters. Colour only: a weight change would break the joining of the letters. */
function Marked({ text }: { text: string }) {
  return text.split(/\{([^}]*)\}/).map((part, i) =>
    i % 2 ? <span key={i} className="text-red-600 dark:text-red-400">{part}</span> : part
  );
}

/** Paragraph-by-paragraph study view: book text, then its explanation, examples and parsing. */
export function StudyContentView({
  content,
  dir,
  fontScaleClass,
}: {
  content: StudyContent;
  dir: "rtl" | "ltr";
  fontScaleClass: string;
}) {
  const { t } = useI18n();
  const s = t.study;
  const citesAyat = useMemo(() => /﴾ ?\([^():]+: ?\d/.test(JSON.stringify(content)), [content]);

  const view = (
    <div className="space-y-7">
      {citesAyat && <RecitationHint />}
      {content.matn && (
        <blockquote
          dir={dir}
          className="rounded-xl px-4 sm:px-5 py-3 border-s-4 space-y-1 text-start"
          style={{ backgroundColor: "var(--gold-soft)", borderColor: "var(--gold)" }}
        >
          <div className="text-[11px] font-semibold text-[var(--gold-dark)]">{s.matnLabel}</div>
          <p className="font-classical text-lg sm:text-xl leading-loose text-[var(--text-main)]">«{content.matn}»</p>
        </blockquote>
      )}

      {content.matn_explanation && (
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-[var(--gold-dark)]">{s.overallMeaning}</h3>
          <div className={fontScaleClass}>
            <MarkdownContent content={content.matn_explanation} dir={dir} />
          </div>
        </section>
      )}

      {/* `?? []`: lessons stored before this field existed do not have it. */}
      {(content.audio ?? []).length > 0 && (
        <section className="space-y-3">
          <h3 className="text-xs font-bold text-[var(--gold-dark)] inline-flex items-center gap-1.5">
            <Headphones className="w-4 h-4" aria-hidden />
            {s.lessonAudioTitle}
          </h3>
          {content.audio.map((a) => (
            <figure key={a.embed_url} className="space-y-1.5">
              <figcaption dir={dir} className="text-sm text-start text-[var(--text-main)]">
                <span className="font-bold">{a.title}</span>
                <span className="text-[var(--text-muted)]"> — {a.speaker}{a.duration && ` (${a.duration})`}</span>
              </figcaption>
              <iframe
                src={a.embed_url}
                title={`${a.title} — ${a.speaker}`}
                loading="lazy"
                allow="autoplay"
                className="w-full h-[170px] rounded-xl border border-[var(--border-soft)]"
              />
            </figure>
          ))}
        </section>
      )}

      <div className="space-y-6">
        {content.segments.map((seg, i) => (
          <section key={i} className="space-y-3 pt-5 border-t border-dashed border-[var(--border-soft)]">
            <div className="text-[11px] text-[var(--text-muted)]">
              {s.segmentLabel} {i + 1}
            </div>
            <blockquote
              dir={dir}
              className="border-s-2 ps-3.5 font-classical text-[1.05rem] sm:text-lg leading-loose text-[var(--text-main)] text-start"
              style={{ borderColor: "var(--gold)" }}
            >
              <span className="block text-[10px] font-sans font-bold text-[var(--gold-dark)] mb-0.5">
                {seg.kind === "idea" ? s.ideaLabel : s.bookTextLabel}
              </span>
              {seg.text}
            </blockquote>
            <div className={fontScaleClass}>
              <MarkdownContent content={seg.explanation} dir={dir} />
            </div>
            {seg.examples.length > 0 && (
              <div dir={dir} className="rounded-xl px-4 py-3 text-sm text-start" style={{ backgroundColor: "rgba(22,163,74,.08)" }}>
                <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 mb-1.5 inline-flex items-center gap-1">
                  <Lightbulb className="w-3.5 h-3.5" aria-hidden />
                  {s.examplesLabel}
                </div>
                <ul className="space-y-1.5">
                  {seg.examples.map((ex, k) => (
                    <li key={k} className="leading-relaxed">
                      <span className="font-classical text-base font-bold text-[var(--text-main)]"><AyahText text={ex.text} render={(x) => <Marked text={x} />} /></span>
                      {ex.note && <span className="text-[var(--text-muted)]"> — {ex.note}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {seg.i3rab.length > 0 && (
              <details className="group rounded-xl border border-[var(--border-soft)]">
                <summary className="list-none [&::-webkit-details-marker]:hidden px-4 py-2.5 cursor-pointer flex items-center justify-between text-xs font-bold text-[var(--text-main)]">
                  <span>{s.i3rabLabel}</span>
                  <ChevronDown className="w-4 h-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <dl dir={dir} className="px-4 pb-3 space-y-2 text-sm text-start">
                  {seg.i3rab.map((x, k) => (
                    <div key={k}>
                      <dt className="font-bold text-[var(--text-main)]">{x.word}</dt>
                      <dd className="text-[var(--text-muted)] leading-relaxed">{x.analysis}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
            {seg.note && (
              <p dir={dir} className="rounded-xl px-4 py-2.5 text-[13px] leading-relaxed text-start bg-amber-500/10 text-[var(--text-main)]">
                <AlertTriangle className="inline w-3.5 h-3.5 -mt-0.5 me-1 text-amber-600" aria-hidden />
                {renderInlineBold(seg.note)}
              </p>
            )}
          </section>
        ))}
      </div>

      {(content.summary || content.pitfalls.length > 0) && (
        <section className="space-y-3 pt-5 border-t border-[var(--border-soft)]">
          {content.summary && (
            <>
              <h3 className="text-xs font-bold text-[var(--gold-dark)]">{s.summaryTitle}</h3>
              <div className={fontScaleClass}>
                <MarkdownContent content={content.summary} dir={dir} />
              </div>
            </>
          )}
          {content.pitfalls.length > 0 && (
            <>
              <h3 className="text-xs font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5 pt-2">
                <AlertTriangle className="w-4 h-4" aria-hidden />
                {s.pitfallsTitle}
              </h3>
              <ul dir={dir} className="space-y-1.5 text-start">
                {content.pitfalls.map((p, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--text-main)]">
                    <span className="w-1.5 h-1.5 rounded-full mt-2.5 shrink-0 bg-amber-500" />
                    <span>{renderInlineBold(p)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {content.terms.length > 0 && (
        <details className="group rounded-xl border border-[var(--border-soft)]">
          <summary className="list-none [&::-webkit-details-marker]:hidden px-4 py-3 cursor-pointer flex items-center justify-between gap-2 text-xs font-bold text-[var(--gold-dark)]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" aria-hidden />
              {s.termsTitle} ({content.terms.length})
            </span>
            <ChevronDown className="w-4 h-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <dl dir={dir} className="px-4 pb-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-start">
            {content.terms.map((term, i) => (
              <div key={i} className="space-y-0.5">
                <dt className="font-bold text-sm text-[var(--text-main)]">{term.term}</dt>
                <dd className="text-xs text-[var(--text-muted)] leading-relaxed">{term.definition}</dd>
                {term.example && (
                  <dd className="text-xs text-[var(--text-muted)]">
                    {s.exampleLabel}: <span className="font-classical text-sm text-[var(--text-main)]">{renderInlineBold(term.example)}</span>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </details>
      )}

      {content.exercise && (
        <section className="space-y-2.5">
          <h3 className="text-xs font-bold text-[var(--gold-dark)] inline-flex items-center gap-1.5">
            <ClipboardList className="w-4 h-4" aria-hidden />
            {content.exercise.source}
          </h3>
          {content.exercise.prompt && <p dir={dir} className="text-sm leading-relaxed text-start text-[var(--text-main)]">{content.exercise.prompt}</p>}
          <ol dir={dir} className="space-y-2 text-start">
            {content.exercise.items.map((item, i) => (
              <li key={i} className="rounded-xl border border-[var(--border-soft)] px-4 py-2.5">
                <p className="font-classical text-base leading-loose text-[var(--text-main)]">
                  <span className="text-[var(--text-muted)] text-xs font-sans me-1.5">{i + 1}.</span>
                  <AyahText text={item.sentence} render={(x) => <Marked text={x} />} />
                </p>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs font-bold text-[var(--gold-dark)]">{s.exerciseShowAnswer}</summary>
                  <div className="pt-1.5 text-sm">
                    <MarkdownContent content={item.answer} dir={dir} />
                  </div>
                </details>
              </li>
            ))}
          </ol>
        </section>
      )}

      <BookQuestions items={content.book_questions} dir={dir} />
    </div>
  );

  return citesAyat ? <RecitationProvider resetKey={content}>{view}</RecitationProvider> : view;
}

/** The questions printed in the book itself, each with its answer folded away. */
export function BookQuestions({ items, dir }: { items: StudyContent["book_questions"]; dir: "rtl" | "ltr" }) {
  const { t } = useI18n();
  const s = t.study;
  if (items.length === 0) return null;

  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-bold text-[var(--gold-dark)] inline-flex items-center gap-1.5">
        <BookOpenText className="w-4 h-4" aria-hidden />
        {s.bookQuestionsTitle}
      </h3>
      <ol dir={dir} className="space-y-2 text-start">
        {items.map((bq, i) => (
          <li key={i} className="rounded-xl border border-[var(--border-soft)] px-4 py-2.5">
            <p className="text-sm font-semibold leading-relaxed text-[var(--text-main)]">{bq.q}</p>
            <details className="mt-1">
              <summary className="cursor-pointer text-xs font-bold text-[var(--gold-dark)]">{s.showAnswer}</summary>
              <div className="pt-1.5 text-sm">
                <MarkdownContent content={bq.a} dir={dir} />
              </div>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
