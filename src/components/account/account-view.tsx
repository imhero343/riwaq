"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Download, GraduationCap, Highlighter, KeyRound, LogOut, Plus, Search as SearchIcon, Sparkles, Upload, UserRound, X } from "lucide-react";
import type { FlattenedSelectOption } from "@/lib/tree";
import { normalizeArabic } from "@/lib/arabic";
import { StagePicker } from "@/components/stage-picker";
import { CityField, CountryField, Field, FormError, GenderField, PasswordField, inputClass } from "./fields";
import { useAccountT } from "./use-account-t";
import { useClassesT } from "./use-classes-t";
import {
  AdminCard,
  JoinedClassesCard,
  ManagerCard,
  ReviewerCard,
  TeachingCard,
  type JoinedClassData,
  type TeacherClassData,
} from "./classes-cards";

interface StudentData {
  name: string;
  phone: string;
  gender: "male" | "female" | null;
  country: string;
  city: string;
  hawzaNodeId: number | null;
  hawzaOther: string | null;
  stageNodeId: number | null;
  studyBookIds: number[];
  teacherStatus: "pending" | "approved" | "rejected" | null;
}

type StageOption = FlattenedSelectOption & { rootId: number };
interface AnnotationSummary {
  volumeId: number;
  volumeTitle: string;
  bookSlug: string;
  bookTitle: string;
  strokes: number;
  notes: number;
}
interface BookOption {
  id: number;
  slug: string;
  title: string;
  author: string;
}

async function patchProfile(body: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch("/api/account/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.error ?? "error";
  } catch {
    return "network";
  }
}

function Card({ title, icon: Icon, children, id }: { title: string; icon: typeof UserRound; children: React.ReactNode; id?: string }) {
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

function SaveRow({ busy, saved, error, label, savingLabel, savedLabel }: { busy: boolean; saved: boolean; error: string | null; label: string; savingLabel: string; savedLabel: string }) {
  return (
    <div className="space-y-2">
      <FormError message={error} />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="h-11 px-6 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
        >
          {busy ? savingLabel : label}
        </button>
        {saved && <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{savedLabel}</span>}
      </div>
    </div>
  );
}

/** Small state helper for each card's save button. */
function useSaver() {
  const { a } = useAccountT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<string | null>) {
    setBusy(true);
    setSaved(false);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err === "network" ? a.failed : err);
    else {
      setSaved(true);
      router.refresh();
    }
  }
  return { busy, saved, error, run };
}

export function AccountView({
  role = "student",
  institutionName = null,
  joinedClasses = [],
  teacherClasses = [],
  student,
  staff,
  hawzas = [],
  stages = [],
  books = [],
  annotations = [],
}: {
  role?: string;
  institutionName?: string | null;
  joinedClasses?: JoinedClassData[];
  teacherClasses?: TeacherClassData[];
  annotations?: AnnotationSummary[];
  student?: StudentData;
  staff?: { name: string; role: string };
  hawzas?: Array<{ id: number; name: string }>;
  stages?: StageOption[];
  books?: BookOption[];
}) {
  const { a } = useAccountT();
  const { c } = useClassesT();
  const router = useRouter();
  const roleLabel =
    role === "teacher"
      ? c.roleTeacher
      : role === "reviewer"
        ? c.roleReviewer
        : role === "manager"
          ? c.roleManager
          : role === "admin"
            ? c.roleAdmin
            : role === "editor"
              ? c.roleEditor
              : null;
  const staffRole = role === "admin" || role === "editor";
  const teaches = role === "teacher" || role === "reviewer" || staffRole;

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    // Cached pages may show the account name; drop them on sign-out.
    if ("caches" in window) await caches.delete("riwaq-pages-v1").catch(() => {});
    router.replace("/");
    router.refresh();
  }

  const logoutButton = (
    <button
      type="button"
      onClick={logout}
      className="w-full h-12 rounded-2xl riwaq-pill text-sm font-semibold text-red-600 dark:text-red-300 flex items-center justify-center gap-2 cursor-pointer"
    >
      <LogOut className="w-4 h-4" aria-hidden />
      {a.logout}
    </button>
  );

  if (!student) {
    return (
      <div className="max-w-xl mx-auto px-4 py-8 space-y-4">
        <h1 className="text-2xl font-bold">{a.accountTitle}</h1>
        <div className="riwaq-card p-5 space-y-3">
          <p className="font-semibold">{staff?.name}</p>
          <p className="text-sm text-[var(--text-muted)]">{a.staffNotice}</p>
          <Link
            href={staff?.role === "reviewer" ? "/review" : "/admin"}
            className="inline-flex h-11 px-5 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold items-center"
          >
            {a.goAdmin}
          </Link>
        </div>
        {logoutButton}
      </div>
    );
  }

  const incomplete = !student.hawzaNodeId && !student.hawzaOther?.trim();

  return (
    <div className="max-w-xl mx-auto px-4 py-6 sm:py-10 space-y-4">
      <header className="flex items-center gap-3">
        <span className="w-14 h-14 rounded-2xl flex items-center justify-center bg-[var(--gold-soft)] text-xl font-bold text-[var(--gold-dark)] shrink-0">
          {student.name.trim().charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="text-xs text-[var(--text-muted)]">{student.gender === "female" ? a.greetingFemale : a.greetingMale}</p>
          <h1 className="text-xl font-bold truncate">{student.name}</h1>
          <p className="text-xs text-[var(--text-muted)]">
            <bdi dir="ltr">{student.phone}</bdi>
          </p>
          {roleLabel && (
            <p className="mt-1 inline-flex text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)]">
              {roleLabel}
              {institutionName && role !== "manager" ? ` · ${institutionName}` : ""}
            </p>
          )}
        </div>
      </header>

      {incomplete && (
        <a
          href="#studies"
          className="block rounded-3xl p-4 border border-[var(--gold)] bg-[var(--gold-soft)] space-y-1"
        >
          <span className="flex items-center gap-2 font-bold text-[var(--gold-dark)] text-sm">
            <Sparkles className="w-4 h-4" aria-hidden />
            {a.completeTitle}
          </span>
          <span className="block text-xs text-[var(--text-main)] leading-relaxed">{a.completeBody}</span>
        </a>
      )}

      {staffRole && <AdminCard />}
      {role === "manager" && institutionName && <ManagerCard institutionName={institutionName} />}
      {role === "reviewer" && <ReviewerCard />}
      {teaches && <TeachingCard classes={teacherClasses} />}
      <StudiesCard student={student} hawzas={hawzas} stages={stages} books={books} />
      <JoinedClassesCard classes={joinedClasses} />
      <AnnotationsCard rows={annotations} />
      {role === "student" && <TeacherCard status={student.teacherStatus} />}
      <DetailsCard student={student} />
      <PasswordCard />
      {logoutButton}
    </div>
  );
}

const OTHER = "other";

function StudiesCard({
  student,
  hawzas,
  stages,
  books,
}: {
  student: StudentData;
  hawzas: Array<{ id: number; name: string }>;
  stages: StageOption[];
  books: BookOption[];
}) {
  const { a } = useAccountT();
  const saver = useSaver();
  const [hawza, setHawza] = useState<string>(
    student.hawzaNodeId ? String(student.hawzaNodeId) : student.hawzaOther ? OTHER : ""
  );
  const [hawzaOther, setHawzaOther] = useState(student.hawzaOther ?? "");
  const [stageId, setStageId] = useState<number | null>(student.stageNodeId);
  const [bookIds, setBookIds] = useState<number[]>(student.studyBookIds);

  const hawzaId = hawza && hawza !== OTHER ? Number(hawza) : null;
  const stageOptions = useMemo(() => stages.filter((s) => s.rootId === hawzaId), [stages, hawzaId]);
  const stageSlug = stageOptions.find((s) => s.id === stageId)?.slug ?? "";

  return (
    <Card title={a.studyInfo} icon={GraduationCap} id="studies">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          saver.run(() =>
            patchProfile({
              hawzaNodeId: hawzaId,
              hawzaOther: hawza === OTHER ? hawzaOther : null,
              stageNodeId: hawzaId ? stageId : null,
              studyBookIds: bookIds,
            })
          );
        }}
      >
        <Field label={a.hawza} htmlFor="acc-hawza">
          <select
            id="acc-hawza"
            value={hawza}
            onChange={(e) => {
              setHawza(e.target.value);
              setStageId(null);
            }}
            className={`${inputClass} cursor-pointer`}
          >
            <option value="">{a.chooseHawza}</option>
            {hawzas.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
            <option value={OTHER}>{a.otherHawza}</option>
          </select>
          {hawza === OTHER && (
            <input
              value={hawzaOther}
              onChange={(e) => setHawzaOther(e.target.value)}
              placeholder={a.otherHawzaPlaceholder}
              aria-label={a.otherHawzaPlaceholder}
              className={`${inputClass} mt-2`}
              maxLength={120}
            />
          )}
        </Field>

        <div className="space-y-1.5">
          <span id="acc-stage-label" className="block text-xs font-semibold text-[var(--text-muted)]">
            {a.stage}
          </span>
          {hawzaId ? (
            <StagePicker
              labelId="acc-stage-label"
              options={stageOptions}
              value={stageSlug}
              allLabel={a.stageAll}
              placeholder={a.stageSearch}
              emptyLabel={a.stageNoMatch}
              onChange={(slug) => setStageId(stageOptions.find((s) => s.slug === slug)?.id ?? null)}
            />
          ) : (
            <p className="text-xs text-[var(--text-muted)] riwaq-pill-soft rounded-2xl px-4 py-3">{a.stageNeedsHawza}</p>
          )}
        </div>

        <BooksField books={books} value={bookIds} onChange={setBookIds} />

        <SaveRow {...saver} label={a.save} savingLabel={a.saving} savedLabel={a.saved} />
      </form>
    </Card>
  );
}

function BooksField({ books, value, onChange }: { books: BookOption[]; value: number[]; onChange: (ids: number[]) => void }) {
  const { a } = useAccountT();
  const [q, setQ] = useState("");
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const matches = useMemo(() => {
    const needle = normalizeArabic(q);
    if (!needle) return [];
    return books
      .filter((b) => !value.includes(b.id))
      .filter((b) => normalizeArabic(`${b.title} ${b.author}`).includes(needle))
      .slice(0, 8);
  }, [q, books, value]);

  return (
    <div className="space-y-2">
      <span className="block text-xs font-semibold text-[var(--text-muted)]">{a.myBooks}</span>
      {value.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">{a.noBooks}</p>
      ) : (
        <ul className="space-y-1.5">
          {value.map((id) => {
            const b = byId.get(id);
            if (!b) return null;
            return (
              <li key={id} className="flex items-center gap-2 riwaq-pill-soft rounded-2xl ps-3 pe-1 py-1">
                <BookOpen className="w-4 h-4 text-[var(--gold-dark)] shrink-0" aria-hidden />
                <Link href={`/books/${b.slug}`} className="flex-1 min-w-0 text-sm font-semibold truncate hover:text-[var(--gold-dark)]">
                  {b.title}
                </Link>
                <button
                  type="button"
                  aria-label={`${a.remove}: ${b.title}`}
                  onClick={() => onChange(value.filter((x) => x !== id))}
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="rounded-2xl border border-[var(--border-soft)] overflow-hidden">
        <div className="flex items-center gap-2 px-3">
          <Plus className="w-4 h-4 text-[var(--text-muted)] shrink-0" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (matches[0]) {
                  onChange([...value, matches[0].id]);
                  setQ("");
                }
              }
            }}
            placeholder={a.addBook}
            aria-label={a.bookSearch}
            className="flex-1 min-w-0 bg-transparent py-3 text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          {q && <SearchIcon className="w-4 h-4 text-[var(--text-muted)]" aria-hidden />}
        </div>
        {matches.length > 0 && (
          <ul className="border-t border-[var(--border-soft)] max-h-64 overflow-y-auto">
            {matches.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => {
                    onChange([...value, b.id]);
                    setQ("");
                  }}
                  className="w-full text-start px-4 py-2.5 hover:bg-[var(--pill-soft)] cursor-pointer"
                >
                  <span className="block text-sm font-semibold">{b.title}</span>
                  <span className="block text-[11px] text-[var(--text-muted)]">{b.author}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TeacherCard({ status }: { status: StudentData["teacherStatus"] }) {
  const { a } = useAccountT();
  const saver = useSaver();
  return (
    <Card title={a.teacherTitle} icon={GraduationCap}>
      {status === "approved" ? (
        <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{a.teacherApproved}</p>
      ) : (
        <>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {status === "rejected" ? a.teacherRejected : a.teacherBody}
          </p>
          {status === "pending" ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-[var(--gold-dark)]">{a.teacherPending}</span>
              <button
                type="button"
                disabled={saver.busy}
                onClick={() => saver.run(() => patchProfile({ requestTeacher: false }))}
                className="h-10 px-4 rounded-2xl riwaq-pill text-xs font-semibold cursor-pointer"
              >
                {a.teacherCancel}
              </button>
            </div>
          ) : (
            status !== "rejected" && (
              <button
                type="button"
                disabled={saver.busy}
                onClick={() => saver.run(() => patchProfile({ requestTeacher: true }))}
                className="h-11 px-5 rounded-2xl riwaq-pill text-sm font-bold text-[var(--gold-dark)] cursor-pointer"
              >
                {a.teacherRequest}
              </button>
            )
          )}
          <FormError message={saver.error} />
        </>
      )}
    </Card>
  );
}

function DetailsCard({ student }: { student: StudentData }) {
  const { a } = useAccountT();
  const saver = useSaver();
  const [name, setName] = useState(student.name);
  const [gender, setGender] = useState<"" | "male" | "female">(student.gender ?? "");
  const [country, setCountry] = useState(student.country);
  const [city, setCity] = useState(student.city);
  return (
    <Card title={a.profile} icon={UserRound}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          saver.run(() => patchProfile({ name, country, city, ...(gender ? { gender } : {}) }));
        }}
      >
        <Field label={a.name} htmlFor="acc-name">
          <input id="acc-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required minLength={2} />
        </Field>
        <GenderField value={gender} onChange={setGender} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CountryField value={country} onChange={setCountry} />
          <CityField country={country} value={city} onChange={setCity} />
        </div>
        <Field label={a.phone} hint={a.phoneReadonly}>
          <input value={student.phone} readOnly dir="ltr" className={`${inputClass} opacity-70 text-start`} aria-readonly />
        </Field>
        <SaveRow {...saver} label={a.save} savingLabel={a.saving} savedLabel={a.saved} />
      </form>
    </Card>
  );
}

function PasswordCard() {
  const { a } = useAccountT();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <details className="riwaq-card p-5 sm:p-6 group">
      <summary className="flex items-center gap-2 text-base font-bold cursor-pointer list-none">
        <KeyRound className="w-[18px] h-[18px] text-[var(--gold-dark)]" aria-hidden />
        {a.changePassword}
      </summary>
      <form
        className="space-y-4 mt-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          setDone(false);
          try {
            const res = await fetch("/api/account/password", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ current, next }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) setError(data.error ?? a.failed);
            else {
              setDone(true);
              setCurrent("");
              setNext("");
            }
          } catch {
            setError(a.failed);
          } finally {
            setBusy(false);
          }
        }}
      >
        <PasswordField label={a.currentPassword} value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordField label={a.newPassword} hint={a.passwordHint} value={next} onChange={setNext} autoComplete="new-password" />
        <FormError message={error} />
        {done && <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{a.passwordChanged}</p>}
        <button type="submit" disabled={busy} className="h-11 px-6 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-60 cursor-pointer">
          {busy ? a.saving : a.save}
        </button>
      </form>
    </details>
  );
}

function AnnotationsCard({ rows }: { rows: AnnotationSummary[] }) {
  const { a } = useAccountT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function importFile(file: File) {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/annotations/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await file.text(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResult({ ok: false, text: data.error ?? a.failed });
        return;
      }
      const parts = [data.imported ? `${a.importDone}: ${data.imported}` : a.importNothing];
      if (data.skipped) parts.push(`${a.importSkipped}: ${data.skipped}`);
      if (data.missingBooks) parts.push(`${a.importMissing}: ${data.missingBooks}`);
      setResult({ ok: true, text: parts.join(" · ") });
      router.refresh();
    } catch {
      setResult({ ok: false, text: a.failed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={a.myAnnotations} icon={Highlighter}>
      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{a.annotationsBody}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)] riwaq-pill-soft rounded-2xl px-4 py-3">{a.noAnnotations}</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.volumeId} className="flex items-center gap-3 riwaq-pill-soft rounded-2xl ps-3 pe-1.5 py-1.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{r.bookTitle}</p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {r.volumeTitle} · {r.strokes} {a.marksCount} · {r.notes} {a.notesCount}
                </p>
              </div>
              <Link
                href={`/books/${r.bookSlug}/read?v=${r.volumeId}`}
                className="h-9 px-3 rounded-xl bg-[var(--gold-soft)] text-[var(--gold-dark)] text-xs font-bold flex items-center shrink-0"
              >
                {a.openBook}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {rows.length > 0 && (
          <a
            href="/api/annotations/export"
            download
            className="h-11 px-4 rounded-2xl riwaq-pill text-sm font-semibold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4 text-[var(--gold-dark)]" aria-hidden />
            {a.exportAll}
          </a>
        )}
        <label className={`h-11 px-4 rounded-2xl riwaq-pill text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ${busy ? "opacity-60 pointer-events-none" : ""}`}>
          <Upload className="w-4 h-4 text-[var(--gold-dark)]" aria-hidden />
          {busy ? a.importing : a.importFile}
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void importFile(f);
            }}
          />
        </label>
      </div>
      {result && (
        <p role="status" className={`text-xs font-semibold ${result.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"}`}>
          {result.text}
        </p>
      )}
    </Card>
  );
}
