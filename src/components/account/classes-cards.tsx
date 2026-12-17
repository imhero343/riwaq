"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ChevronLeft, ClipboardCheck, LayoutDashboard, Plus, School, Users } from "lucide-react";
import { useClassesT } from "./use-classes-t";

export interface JoinedClassData {
  id: number;
  name: string;
  teacherName: string;
  shares: number;
}

export interface TeacherClassData {
  id: number;
  name: string;
  joinCode: string;
  members: number;
  shares: number;
}

export function formatCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

async function post(url: string, method: string, body?: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, data: await res.json().catch(() => ({})) };
  } catch {
    return { ok: false, data: {} };
  }
}

function Section({ title, icon: Icon, children, id }: { title: string; icon: typeof Users; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="riwaq-card p-5 sm:p-6 space-y-4 scroll-mt-24">
      <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-main)]">
        <Icon className="w-[18px] h-[18px] text-[var(--gold-dark)]" aria-hidden />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Student side: join a class with its code, see and leave classes. */
export function JoinedClassesCard({ classes, initialCode = "" }: { classes: JoinedClassData[]; initialCode?: string }) {
  const { c } = useClassesT();
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { ok, data } = await post("/api/classes/join", "POST", { code });
    setBusy(false);
    if (!ok) {
      setMsg({ ok: false, text: (data.error as string) ?? c.failed });
      return;
    }
    const name = String(data.name ?? "");
    setMsg({ ok: true, text: data.already ? c.alreadyJoined(name) : c.joined(name) });
    setCode("");
    router.refresh();
  }

  async function leave(cls: JoinedClassData) {
    if (!window.confirm(c.leaveConfirm(cls.name))) return;
    const res = await post(`/api/classes/${cls.id}/leave`, "POST");
    if (res.ok) router.refresh();
  }

  return (
    <Section title={c.myClasses} icon={Users} id="classes">
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.classesBody}</p>
      <form onSubmit={join} className="flex gap-2">
        <label className="sr-only" htmlFor="join-code">
          {c.joinCode}
        </label>
        <input
          id="join-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={c.joinCodePlaceholder}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          dir="ltr"
          maxLength={12}
          className="flex-1 min-w-0 riwaq-pill rounded-2xl h-11 px-4 text-center font-bold tracking-[0.2em] uppercase focus:outline-none focus:border-[var(--gold)]"
        />
        <button
          disabled={busy || code.replace(/[^a-zA-Z0-9٠-٩۰-۹]/g, "").length < 6}
          className="h-11 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
        >
          {busy ? c.joining : c.join}
        </button>
      </form>
      {msg && (
        <p className={`text-xs font-semibold ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"}`} role="status">
          {msg.text}
        </p>
      )}
      {classes.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">{c.noJoined}</p>
      ) : (
        <ul className="space-y-2">
          {classes.map((cls) => (
            <li key={cls.id} className="flex items-center gap-3 riwaq-pill-soft rounded-2xl ps-3 pe-1.5 py-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold truncate">{cls.name}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {c.teacherOf(cls.teacherName)} · {c.sharesCount(cls.shares)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => leave(cls)}
                className="h-9 px-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
              >
                {c.leave}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Teacher side: create classes and open one to manage it. */
export function TeachingCard({ classes }: { classes: TeacherClassData[] }) {
  const { c } = useClassesT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { ok, data } = await post("/api/classes", "POST", { name });
    setBusy(false);
    if (!ok) {
      setError((data.error as string) ?? c.failed);
      return;
    }
    router.push(`/account/classes/${data.id}`);
  }

  return (
    <Section title={c.teaching} icon={School} id="teaching">
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.teachingBody}</p>
      {classes.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">{c.noClasses}</p>
      ) : (
        <ul className="space-y-2">
          {classes.map((cls) => (
            <li key={cls.id}>
              <Link
                href={`/account/classes/${cls.id}`}
                className="flex items-center gap-3 riwaq-pill-soft rounded-2xl px-3 py-2.5 hover:border-[var(--gold)]"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{cls.name}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {c.membersCount(cls.members)} · {c.sharesCount(cls.shares)}
                  </p>
                </div>
                <bdi dir="ltr" className="text-xs font-bold tracking-wider text-[var(--gold-dark)]">
                  {formatCode(cls.joinCode)}
                </bdi>
                <ChevronLeft className="w-4 h-4 text-[var(--text-muted)] rtl:rotate-0 ltr:rotate-180" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <form onSubmit={create} className="space-y-2">
          <label className="block space-y-1">
            <span className="block text-xs font-semibold text-[var(--text-muted)]">{c.className}</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={c.classNamePlaceholder}
              required
              minLength={2}
              maxLength={80}
              autoFocus
              className="w-full riwaq-pill rounded-2xl h-11 px-4 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
          </label>
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy} className="h-11 px-6 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-60 cursor-pointer">
              {c.create}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-11 px-4 rounded-2xl riwaq-pill text-sm cursor-pointer">
              {c.cancel}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="h-11 px-5 rounded-2xl riwaq-pill text-sm font-bold text-[var(--gold-dark)] inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden />
          {c.newClass}
        </button>
      )}
    </Section>
  );
}

export function ManagerCard({ institutionName }: { institutionName: string }) {
  const { c } = useClassesT();
  return (
    <Section title={`${c.institution}: ${institutionName}`} icon={Building2}>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.institutionBody}</p>
      <Link href="/account/institution" className="inline-flex h-11 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold items-center">
        {c.openInstitution}
      </Link>
    </Section>
  );
}

export function ReviewerCard() {
  const { c } = useClassesT();
  return (
    <Section title={c.reviewArea} icon={ClipboardCheck}>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.reviewBody}</p>
      <Link href="/review" className="inline-flex h-11 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold items-center">
        {c.reviewArea}
      </Link>
    </Section>
  );
}

export function AdminCard() {
  const { c } = useClassesT();
  return (
    <Section title={c.adminArea} icon={LayoutDashboard}>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{c.adminBody}</p>
      <Link href="/admin" className="inline-flex h-11 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold items-center">
        {c.adminArea}
      </Link>
    </Section>
  );
}
