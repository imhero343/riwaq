"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Copy, Layers, MessageCircle, Pencil, RefreshCw, Trash2, Users } from "lucide-react";
import { useI18n } from "@/components/i18n-provider";
import { READER_MESSAGES } from "@/lib/reader-i18n";
import { formatCode } from "./classes-cards";
import { useClassesT } from "./use-classes-t";

interface Member {
  id: number;
  name: string;
  city: string | null;
  joinedAt: string;
}

interface ClassShare {
  token: string;
  title: string | null;
  pageFrom: number | null;
  pageTo: number | null;
  bookSlug: string;
  bookTitle: string;
  volumeTitle: string;
}

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return null;
    return (await res.json().catch(() => ({}))).error ?? "error";
  } catch {
    return "error";
  }
}

/** The teacher's page for one class: code, students and what was published to it. */
export function ClassManager({
  cls,
  members,
  shares,
}: {
  cls: { id: number; name: string; joinCode: string };
  members: Member[];
  shares: ClassShare[];
}) {
  const { c } = useClassesT();
  const { locale } = useI18n();
  const r = READER_MESSAGES[locale];
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(cls.name);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = formatCode(cls.joinCode);

  async function act(fn: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err === "error" ? c.failed : err);
    else router.refresh();
    return !err;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt(c.copy, code);
    }
  }


  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-10 space-y-4">
      <Link href="/account#teaching" className="inline-flex items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text-main)]">
        <ArrowRight className="w-4 h-4 ltr:rotate-180" aria-hidden />
        {c.backToAccount}
      </Link>

      {renaming ? (
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act(() => send(`/api/classes/${cls.id}`, "PATCH", { name }))) setRenaming(false);
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={80}
            autoFocus
            aria-label={c.className}
            className="flex-1 min-w-0 riwaq-pill rounded-2xl h-11 px-4 text-base font-bold"
          />
          <button disabled={busy} className="h-11 px-4 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">
            <Check className="w-4 h-4" aria-label={c.rename} />
          </button>
        </form>
      ) : (
        <h1 className="text-2xl font-bold flex items-center gap-2">
          {cls.name}
          <button
            type="button"
            onClick={() => setRenaming(true)}
            aria-label={c.rename}
            className="w-8 h-8 rounded-lg hover:bg-[var(--pill)] flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
          >
            <Pencil className="w-4 h-4" aria-hidden />
          </button>
        </h1>
      )}

      <section className="riwaq-card p-5 sm:p-6 space-y-3 text-center">
        <p className="text-xs font-semibold text-[var(--text-muted)]">{c.codeTitle}</p>
        <p dir="ltr" className="text-4xl font-black tracking-[0.25em] text-[var(--gold-dark)] select-all">
          {code}
        </p>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.codeHint}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={copy} className="h-10 px-4 rounded-2xl riwaq-pill text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            {copied ? <Check className="w-4 h-4" aria-hidden /> : <Copy className="w-4 h-4" aria-hidden />}
            {copied ? c.copied : c.copy}
          </button>
          <button
            type="button"
            onClick={() => {
              const text = c.inviteText(cls.name, code, `${window.location.origin}/account`);
              window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
            }}
            className="h-10 px-4 rounded-2xl bg-[#1FA855] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" aria-hidden />
            {c.sendWhatsapp}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => window.confirm(c.newCodeConfirm) && act(() => send(`/api/classes/${cls.id}`, "PATCH", { newCode: true }))}
            className="h-10 px-4 rounded-2xl riwaq-pill text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden />
            {c.newCode}
          </button>
        </div>
      </section>

      {error && <p className="text-xs font-semibold text-red-600">{error}</p>}

      <section className="riwaq-card p-5 sm:p-6 space-y-3">
        <h2 className="flex items-center gap-2 font-bold">
          <Users className="w-[18px] h-[18px] text-[var(--gold-dark)]" aria-hidden />
          {c.members} <span className="text-sm font-normal text-[var(--text-muted)]">({members.length})</span>
        </h2>
        {members.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">{c.noMembers}</p>
        ) : (
          <ul className="divide-y divide-[var(--border-soft)]">
            {members.map((m) => (
              <li key={m.id} className="py-2.5 flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-dark)] font-bold flex items-center justify-center shrink-0">
                  {m.name.trim().charAt(0)}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{m.name}</p>
                  {m.city && <p className="text-[11px] text-[var(--text-muted)]">{m.city}</p>}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    window.confirm(c.removeConfirm(m.name)) && act(() => send(`/api/classes/${cls.id}/members/${m.id}`, "DELETE"))
                  }
                  className="h-9 px-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                  {c.removeMember}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="riwaq-card p-5 sm:p-6 space-y-3">
        <h2 className="flex items-center gap-2 font-bold">
          <Layers className="w-[18px] h-[18px] text-[var(--gold-dark)]" aria-hidden />
          {c.classShares}
        </h2>
        {shares.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.noClassShares}</p>
        ) : (
          <ul className="space-y-2">
            {shares.map((s) => (
              <li key={s.token} className="flex items-center gap-2 riwaq-pill-soft rounded-2xl ps-3 pe-1.5 py-2">
                <Link href={`/books/${s.bookSlug}/read?share=${s.token}`} className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">{s.title || s.bookTitle}</p>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {s.title ? `${s.bookTitle} · ` : ""}
                    {r.pagesRange(s.pageFrom, s.pageTo)}
                  </p>
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => window.confirm(r.stopConfirm) && act(() => send(`/api/shares/${s.token}`, "DELETE"))}
                  className="h-9 px-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                  {c.stop}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm(c.deleteConfirm)) return;
          if (await act(() => send(`/api/classes/${cls.id}`, "DELETE"))) router.replace("/account#teaching");
        }}
        className="w-full h-12 rounded-2xl riwaq-pill text-sm font-semibold text-red-600 inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <Trash2 className="w-4 h-4" aria-hidden />
        {c.deleteClass}
      </button>
    </div>
  );
}
