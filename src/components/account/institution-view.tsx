"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Building2, Send, UserMinus, UserPlus, Users } from "lucide-react";
import { COUNTRY_BY_CODE } from "@/lib/student";
import type { InstitutionTeacher } from "@/lib/institutions";
import { PhoneField } from "./fields";
import { useClassesT } from "./use-classes-t";

interface RequestRow {
  id: number;
  kind: "add" | "remove";
  targetId: number;
  targetName: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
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

/** The institution manager's page: its teachers, and requests to the admin. */
export function InstitutionView({
  institution,
  teachers,
  requests,
  defaultCountry,
}: {
  institution: { id: number; name: string; kind: string };
  teachers: InstitutionTeacher[];
  requests: RequestRow[];
  defaultCountry: string;
}) {
  const { c } = useClassesT();
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [dial, setDial] = useState(COUNTRY_BY_CODE.get(defaultCountry)?.dial ?? "+964");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState<InstitutionTeacher | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pendingRemove = new Set(requests.filter((r) => r.status === "pending" && r.kind === "remove").map((r) => r.targetId));

  async function submit(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    const err = await send("/api/institution/requests", "POST", body);
    setBusy(false);
    if (err) {
      setMsg({ ok: false, text: err === "error" ? c.failed : err });
      return false;
    }
    setMsg({ ok: true, text: c.sent });
    setNote("");
    setPhone("");
    router.refresh();
    return true;
  }

  const statusLabel = (s: RequestRow["status"]) =>
    s === "pending" ? c.statusPending : s === "approved" ? c.statusApproved : c.statusRejected;
  const statusClass = (s: RequestRow["status"]) =>
    s === "pending" ? "text-[var(--gold-dark)]" : s === "approved" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600";

  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-10 space-y-4">
      <Link href="/account" className="inline-flex items-center gap-1.5 text-sm text-[var(--text-muted)] hover:text-[var(--text-main)]">
        <ArrowRight className="w-4 h-4 ltr:rotate-180" aria-hidden />
        {c.backToAccount}
      </Link>
      <header className="flex items-center gap-3">
        <span className="w-14 h-14 rounded-2xl flex items-center justify-center bg-[var(--gold-soft)] text-[var(--gold-dark)] shrink-0">
          <Building2 className="w-7 h-7" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-[var(--text-muted)]">{c.institution}</p>
          <h1 className="text-xl font-bold">{institution.name}</h1>
        </div>
      </header>

      {msg && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm font-semibold riwaq-pill-soft ${msg.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-600"}`}>
          {msg.text}
        </p>
      )}

      <section className="riwaq-card p-5 sm:p-6 space-y-3">
        <h2 className="flex items-center gap-2 font-bold">
          <Users className="w-[18px] h-[18px] text-[var(--gold-dark)]" aria-hidden />
          {c.teachers} <span className="text-sm font-normal text-[var(--text-muted)]">({teachers.length})</span>
        </h2>
        {teachers.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">{c.noTeachers}</p>
        ) : (
          <ul className="divide-y divide-[var(--border-soft)]">
            {teachers.map((t) => (
              <li key={t.id} className="py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">
                    {t.name}
                    {t.role === "reviewer" && <span className="ms-2 text-[11px] font-semibold text-[var(--gold-dark)]">{c.roleReviewer}</span>}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    <bdi dir="ltr">{t.phone}</bdi>
                    {t.city ? ` · ${t.city}` : ""} · {c.teacherStats(t.classes, t.students)}
                  </p>
                </div>
                {pendingRemove.has(t.id) ? (
                  <span className="text-[11px] font-semibold text-[var(--gold-dark)]">{c.statusPending}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRemoving(t);
                      setNote("");
                      setMsg(null);
                    }}
                    className="h-9 px-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserMinus className="w-3.5 h-3.5" aria-hidden />
                    {c.requestRemove}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {removing && (
          <form
            className="rounded-2xl border border-red-500/30 bg-red-500/5 p-3 space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await submit({ kind: "remove", userId: removing.id, note })) setRemoving(null);
            }}
          >
            <p className="text-sm font-bold">
              {c.requestRemove}: {removing.name}
            </p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder={c.removeReason}
              className="w-full riwaq-pill rounded-2xl p-3 text-sm resize-none"
            />
            <div className="flex gap-2">
              <button disabled={busy} className="h-10 px-4 rounded-2xl bg-red-600 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Send className="w-4 h-4" aria-hidden />
                {c.send}
              </button>
              <button type="button" onClick={() => setRemoving(null)} className="h-10 px-4 rounded-2xl riwaq-pill text-sm cursor-pointer">
                {c.cancel}
              </button>
            </div>
          </form>
        )}

        {adding ? (
          <form
            className="rounded-2xl border border-[var(--gold)] bg-[var(--gold-soft)] p-3 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await submit({ kind: "add", dial, phone, note })) setAdding(false);
            }}
          >
            <p className="text-sm font-bold text-[var(--gold-dark)]">{c.requestAdd}</p>
            <p className="text-[11px] leading-relaxed">{c.requestAddHint}</p>
            <PhoneField dial={dial} phone={phone} onDial={setDial} onPhone={setPhone} />
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder={c.note}
              className="w-full riwaq-pill rounded-2xl p-3 text-sm resize-none"
            />
            <div className="flex gap-2">
              <button disabled={busy} className="h-10 px-4 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Send className="w-4 h-4" aria-hidden />
                {c.send}
              </button>
              <button type="button" onClick={() => setAdding(false)} className="h-10 px-4 rounded-2xl riwaq-pill text-sm cursor-pointer">
                {c.cancel}
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setRemoving(null);
              setNote("");
              setMsg(null);
            }}
            className="h-11 px-5 rounded-2xl riwaq-pill text-sm font-bold text-[var(--gold-dark)] inline-flex items-center gap-2 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" aria-hidden />
            {c.requestAdd}
          </button>
        )}
      </section>

      {requests.length > 0 && (
        <section className="riwaq-card p-5 sm:p-6 space-y-3">
          <h2 className="font-bold">{c.myRequests}</h2>
          <ul className="space-y-1.5">
            {requests.map((r) => (
              <li key={r.id} className="flex items-center gap-2 riwaq-pill-soft rounded-2xl ps-3 pe-1.5 py-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold truncate">
                    {r.kind === "add" ? c.reqAdd : c.reqRemove}: {r.targetName}
                  </p>
                  <p className={`text-[11px] font-semibold ${statusClass(r.status)}`}>
                    {statusLabel(r.status)} · <span className="font-normal text-[var(--text-muted)]">{new Date(r.createdAt).toLocaleDateString()}</span>
                  </p>
                </div>
                {r.status === "pending" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      await send(`/api/institution/requests/${r.id}`, "DELETE");
                      setBusy(false);
                      router.refresh();
                    }}
                    className="h-9 px-3 rounded-xl text-xs font-semibold text-[var(--text-muted)] hover:bg-[var(--pill)] cursor-pointer"
                  >
                    {c.withdraw}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
