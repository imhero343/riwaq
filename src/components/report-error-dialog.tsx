"use client";

import { useState } from "react";
import { CheckCircle2, Quote, X } from "lucide-react";
import { useI18n } from "./i18n-provider";

/** Student "report an error" form for one study topic. */
export function ReportErrorDialog({
  topicId,
  topicTitle,
  initialQuote,
  onClose,
}: {
  topicId: number;
  topicTitle: string;
  initialQuote: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [quote, setQuote] = useState(initialQuote);
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/study/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicId, quote: quote.trim() || null, body: body.trim(), website }),
      });
      setState(res.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={t.study.reportTitle}>
      <div className="fixed inset-0 bg-black/45" onClick={onClose} />
      <div className="relative z-10 w-full sm:max-w-lg bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl border border-[var(--border-soft)] p-5 space-y-3 shadow-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-bold text-sm text-[var(--text-main)]">{t.study.reportTitle}</h2>
            <p className="text-[11px] text-[var(--text-muted)] line-clamp-1">{topicTitle}</p>
          </div>
          <button type="button" aria-label={t.common.close} onClick={onClose} className="w-8 h-8 shrink-0 rounded-lg riwaq-pill flex items-center justify-center cursor-pointer">
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>

        {state === "sent" ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" aria-hidden />
            <p className="text-sm text-[var(--text-main)]">{t.study.reportThanks}</p>
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-xs riwaq-pill cursor-pointer">
              {t.common.close}
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-1">
                <Quote className="w-3 h-3" aria-hidden />
                {t.study.reportQuoteLabel}
              </span>
              <textarea
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                rows={2}
                maxLength={1500}
                className="w-full rounded-lg px-3 py-2 text-xs leading-relaxed riwaq-pill"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">{t.study.reportBodyLabel}</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={4}
                maxLength={3000}
                required
                autoFocus
                className="w-full rounded-lg px-3 py-2 text-sm leading-relaxed riwaq-pill"
              />
            </label>
            {/* Honeypot: hidden from people, filled by bots */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              aria-hidden
            />
            {state === "error" && <p className="text-xs text-red-600">{t.study.reportFailed}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={state === "sending" || body.trim().length < 5}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {state === "sending" ? t.study.reportSending : t.study.reportSend}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
