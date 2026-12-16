"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Link2, MessageCircle, Megaphone, Users } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { READER_MESSAGES } from "@/lib/reader-i18n";
import { Sheet } from "./sheet";

export interface PublicShare {
  token: string;
  ownerName: string;
  volumeId: number;
  pageFrom: number | null;
  pageTo: number | null;
  kinds: "all" | "marks" | "notes";
  title: string | null;
  published: boolean;
  /** Set when shared with one class only. */
  className?: string | null;
}

export function shareUrl(bookSlug: string, token: string): string {
  return `${window.location.origin}/books/${bookSlug}/read?share=${token}`;
}

/** Create a share link for some of my annotations, and manage my existing links. */
export function ShareSheet({
  volumeId,
  bookSlug,
  bookTitle,
  currentPage,
  numPages,
  canPublish,
  myClasses = [],
  onClose,
}: {
  volumeId: number;
  bookSlug: string;
  bookTitle: string;
  currentPage: number;
  numPages: number;
  canPublish: boolean;
  myClasses?: Array<{ id: number; name: string }>;
  onClose: () => void;
}) {
  const { locale } = useI18n();
  const r = READER_MESSAGES[locale];
  const [scope, setScope] = useState<"all" | "pages">("pages");
  const [from, setFrom] = useState(String(currentPage));
  const [to, setTo] = useState(String(currentPage));
  const [kinds, setKinds] = useState<"all" | "marks" | "notes">("all");
  const [title, setTitle] = useState("");
  // "link" | "book" | a class id
  const [audience, setAudience] = useState<"link" | "book" | number>("link");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<PublicShare | null>(null);
  const [copied, setCopied] = useState(false);
  const [mine, setMine] = useState<PublicShare[]>([]);

  async function loadMine() {
    const res = await fetch(`/api/shares?volumeId=${volumeId}`).catch(() => null);
    if (res?.ok) setMine((await res.json()).shares ?? []);
  }
  useEffect(() => {
    void loadMine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volumeId]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const clamp = (v: string) => Math.min(numPages || 20000, Math.max(1, Math.round(Number(v) || 1)));
    let pageFrom: number | null = null;
    let pageTo: number | null = null;
    if (scope === "pages") {
      pageFrom = clamp(from);
      pageTo = clamp(to);
      if (pageFrom > pageTo) [pageFrom, pageTo] = [pageTo, pageFrom];
    }
    try {
      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          volumeId,
          pageFrom,
          pageTo,
          kinds,
          title: title.trim() || null,
          publish: canPublish && audience === "book",
          classId: canPublish && typeof audience === "number" ? audience : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "error");
        return;
      }
      setCreated(data.share);
      void loadMine();
    } catch {
      setError("error");
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt(r.copy, url);
    }
  }

  async function stop(token: string) {
    if (!window.confirm(r.stopConfirm)) return;
    await fetch(`/api/shares/${token}`, { method: "DELETE" }).catch(() => null);
    if (created?.token === token) setCreated(null);
    void loadMine();
  }

  const radio = (active: boolean) =>
    `h-10 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
      active ? "bg-[var(--gold-soft)] border-[var(--gold)] text-[var(--gold-dark)]" : "riwaq-pill"
    }`;

  return (
    <Sheet onClose={onClose} label={r.shareTitle} tall>
      <div className="space-y-4 overflow-y-auto max-h-[70dvh] -mx-1 px-1">
        {created ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 font-bold text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4" aria-hidden /> {r.linkReady}
            </p>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">{created.className ? r.audienceClassHint : r.linkHint}</p>
            <div className="flex gap-2" dir="ltr">
              <input readOnly value={shareUrl(bookSlug, created.token)} className="flex-1 min-w-0 riwaq-pill rounded-2xl h-11 px-3 text-xs" onFocus={(e) => e.target.select()} />
              <button type="button" onClick={() => copy(shareUrl(bookSlug, created.token))} className="h-11 px-4 rounded-2xl bg-[var(--navy)] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                {copied ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
                {copied ? r.copied : r.copy}
              </button>
            </div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${created.title || r.layerBy(created.ownerName)} — ${bookTitle}\n${shareUrl(bookSlug, created.token)}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-11 px-4 rounded-2xl bg-[#1FA855] text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4" aria-hidden />
              {r.sendWhatsapp}
            </a>
          </div>
        ) : (
          <form onSubmit={create} className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text-muted)]">{r.shareScope}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={radio(scope === "pages")} onClick={() => setScope("pages")}>
                  {r.scopePages}
                </button>
                <button type="button" className={radio(scope === "all")} onClick={() => setScope("all")}>
                  {r.scopeAll}
                </button>
              </div>
              {scope === "pages" && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[var(--text-muted)]">{r.fromPage}</span>
                    <input type="number" inputMode="numeric" min={1} max={numPages} value={from} onChange={(e) => setFrom(e.target.value)} className="w-full riwaq-pill rounded-xl h-10 px-3 text-center font-bold" />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[11px] text-[var(--text-muted)]">{r.toPage}</span>
                    <input type="number" inputMode="numeric" min={1} max={numPages} value={to} onChange={(e) => setTo(e.target.value)} className="w-full riwaq-pill rounded-xl h-10 px-3 text-center font-bold" />
                  </label>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text-muted)]">{r.shareKinds}</p>
              <div className="flex flex-wrap gap-2">
                {(["all", "marks", "notes"] as const).map((k) => (
                  <button key={k} type="button" className={radio(kinds === k)} onClick={() => setKinds(k)}>
                    {k === "all" ? r.kindsAll : k === "marks" ? r.kindsMarks : r.kindsNotes}
                  </button>
                ))}
              </div>
            </div>
            <label className="block space-y-1">
              <span className="block text-xs font-semibold text-[var(--text-muted)]">{r.shareLabel}</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={r.shareLabelPlaceholder} className="w-full riwaq-pill rounded-2xl h-11 px-4 text-sm" />
            </label>
            {canPublish && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-muted)]">{r.audience}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={radio(audience === "link")} onClick={() => setAudience("link")}>
                    <Link2 className="w-3.5 h-3.5 inline me-1" aria-hidden />
                    {r.audienceLink}
                  </button>
                  {myClasses.map((cl) => (
                    <button key={cl.id} type="button" className={radio(audience === cl.id)} onClick={() => setAudience(cl.id)}>
                      <Users className="w-3.5 h-3.5 inline me-1" aria-hidden />
                      {cl.name}
                    </button>
                  ))}
                  <button type="button" className={radio(audience === "book")} onClick={() => setAudience("book")}>
                    <Megaphone className="w-3.5 h-3.5 inline me-1" aria-hidden />
                    {r.audienceBook}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {audience === "link" ? r.audienceLinkHint : audience === "book" ? r.audienceBookHint : r.audienceClassHint}
                  {myClasses.length === 0 && <> {r.noClassesYet}</>}
                </p>
              </div>
            )}
            {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
            <button disabled={busy} className="w-full h-11 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer">
              {audience === "link" ? <Link2 className="w-4 h-4" aria-hidden /> : <Megaphone className="w-4 h-4" aria-hidden />}
              {audience === "link" ? r.createLink : r.publishNow}
            </button>
          </form>
        )}

        {mine.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[var(--border-soft)]">
            <p className="text-xs font-semibold text-[var(--text-muted)]">{r.myLinks}</p>
            <ul className="space-y-1.5">
              {mine.map((sh) => (
                <li key={sh.token} className="flex items-center gap-2 riwaq-pill-soft rounded-2xl ps-3 pe-1.5 py-1.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                      {sh.published && <Megaphone className="w-3.5 h-3.5 text-[var(--gold-dark)] shrink-0" aria-label={r.published} />}
                      {sh.className && <Users className="w-3.5 h-3.5 text-[var(--gold-dark)] shrink-0" aria-label={sh.className} />}
                      {sh.title || r.pagesRange(sh.pageFrom, sh.pageTo)}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {sh.className ? `${sh.className} · ` : ""}
                      {r.pagesRange(sh.pageFrom, sh.pageTo)} · {sh.kinds === "all" ? r.kindsAll : sh.kinds === "marks" ? r.kindsMarks : r.kindsNotes}
                    </p>
                  </div>
                  <button type="button" onClick={() => copy(shareUrl(bookSlug, sh.token))} aria-label={r.copy} className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-[var(--pill)] cursor-pointer">
                    <Copy className="w-4 h-4" aria-hidden />
                  </button>
                  <button type="button" onClick={() => stop(sh.token)} className="h-9 px-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer">
                    {r.stopLink}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  );
}
