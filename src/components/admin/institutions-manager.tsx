"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Check, Pencil, Plus, Trash2, UserMinus, UserPlus, X } from "lucide-react";
import { COUNTRIES } from "@/lib/student";
import { INSTITUTION_KINDS, ROLE_LABELS } from "@/lib/roles";
import type { InstitutionRequestRow } from "@/lib/institutions";

interface InstitutionRow {
  id: number;
  name: string;
  kind: "hawza" | "college";
  country: string;
  countryLabel: string;
  city: string;
  hawzaNodeId: number | null;
  managers: string[];
  teachers: number;
}

interface FormState {
  id: number | null;
  name: string;
  kind: "hawza" | "college";
  country: string;
  city: string;
  hawzaNodeId: number | null;
}

const EMPTY: FormState = { id: null, name: "", kind: "hawza", country: "IQ", city: "", hawzaNodeId: null };

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return null;
    return (await res.json().catch(() => ({}))).error ?? "تعذّر الحفظ";
  } catch {
    return "تعذّر الاتصال بالخادم";
  }
}

export function InstitutionsManager({
  institutions,
  requests,
  hawzas,
}: {
  institutions: InstitutionRow[];
  requests: InstitutionRequestRow[];
  hawzas: Array<{ id: number; name: string }>;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const pending = requests.filter((r) => r.status === "pending");
  const decided = requests.filter((r) => r.status !== "pending").slice(0, 15);

  async function run(fn: () => Promise<string | null>, ok?: string) {
    setBusy(true);
    setMessage(null);
    const err = await fn();
    setBusy(false);
    setMessage(err ?? ok ?? null);
    if (!err) router.refresh();
    return !err;
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError(null);
    const body = {
      name: form.name,
      kind: form.kind,
      country: form.country,
      city: form.city,
      hawzaNodeId: form.hawzaNodeId,
    };
    const err = await send(form.id ? `/api/admin/institutions/${form.id}` : "/api/admin/institutions", form.id ? "PATCH" : "POST", body);
    setBusy(false);
    if (err) setError(err);
    else {
      setForm(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">المؤسسات</h1>
          <p className="text-sm text-[var(--text-muted)] max-w-xl leading-relaxed">
            الحوزات والكليات الإسلامية. اجعل أحد الحسابات «مسؤول مؤسسة» من صفحة الحسابات، فيرى أساتذة مؤسسته ويرسل
            طلبات إضافة أستاذ أو حذفه، وتظهر الطلبات هنا.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setForm({ ...EMPTY });
          }}
          className="h-10 px-4 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden /> إضافة مؤسسة
        </button>
      </div>

      {message && <p className="rounded-2xl px-4 py-3 text-sm riwaq-pill-soft">{message}</p>}

      <section className="riwaq-card p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold">
          طلبات المسؤولين {pending.length > 0 && <span className="text-[var(--gold-dark)]">({pending.length} جديد)</span>}
        </h2>
        {pending.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-2">لا توجد طلبات قيد الانتظار.</p>
        ) : (
          <ul className="space-y-2">
            {pending.map((r) => (
              <li key={r.id} className="rounded-2xl border border-[var(--border-soft)] p-3 flex flex-wrap items-start gap-3">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    r.kind === "add" ? "bg-emerald-500/10 text-emerald-600" : "bg-red-500/10 text-red-600"
                  }`}
                >
                  {r.kind === "add" ? <UserPlus className="w-4 h-4" aria-hidden /> : <UserMinus className="w-4 h-4" aria-hidden />}
                </span>
                <div className="flex-1 min-w-52 space-y-0.5">
                  <p className="text-sm font-bold">
                    {r.kind === "add" ? "إضافة أستاذ" : "حذف أستاذ"}: {r.targetName}
                    <span className="ms-2 text-xs font-normal text-[var(--text-muted)]">
                      ({ROLE_LABELS[r.targetRole] ?? r.targetRole}) <bdi dir="ltr">{r.targetPhone}</bdi>
                    </span>
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {r.institutionName} — طلبه {r.requesterName ?? "—"} في {new Date(r.createdAt).toLocaleDateString("ar")}
                  </p>
                  {r.note && <p className="text-xs leading-relaxed riwaq-pill-soft rounded-xl px-3 py-2 mt-1">{r.note}</p>}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(
                        () => send(`/api/admin/institution-requests/${r.id}`, "PATCH", { status: "approved" }),
                        r.kind === "add" ? `صار ${r.targetName} أستاذاً في ${r.institutionName}` : `أُزيل ${r.targetName} من ${r.institutionName}`
                      )
                    }
                    className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden /> موافقة
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => send(`/api/admin/institution-requests/${r.id}`, "PATCH", { status: "rejected" }))}
                    className="h-9 px-3 rounded-xl riwaq-pill text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden /> رفض
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {decided.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-[var(--text-muted)]">آخر الطلبات المحسومة</summary>
            <ul className="mt-2 space-y-1">
              {decided.map((r) => (
                <li key={r.id} className="text-[var(--text-muted)]">
                  {r.status === "approved" ? "✓" : "✗"} {r.kind === "add" ? "إضافة" : "حذف"} {r.targetName} — {r.institutionName}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="space-y-2">
        {institutions.length === 0 ? (
          <p className="riwaq-card p-6 text-center text-sm text-[var(--text-muted)]">لا توجد مؤسسات بعد.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {institutions.map((i) => (
              <li key={i.id} className="riwaq-card p-4 flex items-start gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[var(--gold-soft)] text-[var(--gold-dark)] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" aria-hidden />
                </span>
                <div className="flex-1 min-w-0 space-y-0.5">
                  <p className="font-bold">{i.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {INSTITUTION_KINDS[i.kind]} · {[i.countryLabel, i.city].filter(Boolean).join("، ")}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    المسؤول: {i.managers.length ? i.managers.join("، ") : "لم يُعيَّن"} ·{" "}
                    <Link href={`/admin/students?institution=${i.id}`} className="underline">
                      {i.teachers} أستاذ
                    </Link>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`تعديل ${i.name}`}
                  onClick={() => {
                    setError(null);
                    setForm({ id: i.id, name: i.name, kind: i.kind, country: i.country, city: i.city, hawzaNodeId: i.hawzaNodeId });
                  }}
                  className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer"
                >
                  <Pencil className="w-4 h-4" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`حذف ${i.name}`}
                  disabled={busy}
                  onClick={() => {
                    if (confirm(`حذف «${i.name}»؟ يرجع مسؤولوها طلاباً، ويبقى أساتذتها أساتذة بلا مؤسسة.`)) {
                      run(() => send(`/api/admin/institutions/${i.id}`, "DELETE"), "حُذفت المؤسسة");
                    }
                  }}
                  className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center text-red-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-label="مؤسسة">
          <div className="absolute inset-0 bg-black/45" onClick={() => setForm(null)} />
          <form onSubmit={save} className="relative riwaq-card p-6 w-full max-w-md space-y-4 max-h-[90dvh] overflow-y-auto">
            <h2 className="font-bold">{form.id ? `تعديل ${form.name}` : "مؤسسة جديدة"}</h2>
            <label className="block space-y-1">
              <span className="block text-xs font-semibold text-[var(--text-muted)]">الاسم</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                minLength={2}
                placeholder="مثلاً: حوزة الإمام الصادق — النجف"
                className="w-full riwaq-pill rounded-2xl h-11 px-4 text-sm"
              />
            </label>
            <div className="flex gap-2">
              {(Object.keys(INSTITUTION_KINDS) as Array<keyof typeof INSTITUTION_KINDS>).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm({ ...form, kind: k })}
                  className={`flex-1 h-10 rounded-xl text-sm font-semibold border cursor-pointer ${
                    form.kind === k ? "bg-[var(--gold-soft)] border-[var(--gold)] text-[var(--gold-dark)]" : "riwaq-pill"
                  }`}
                >
                  {INSTITUTION_KINDS[k]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="block text-xs font-semibold text-[var(--text-muted)]">الدولة</span>
                <select
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className="w-full riwaq-pill rounded-2xl h-11 px-3 text-sm cursor-pointer"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.ar}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="block text-xs font-semibold text-[var(--text-muted)]">المدينة</span>
                <input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  className="w-full riwaq-pill rounded-2xl h-11 px-4 text-sm"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="block text-xs font-semibold text-[var(--text-muted)]">ربطها بحوزة في شجرة المناهج (اختياري)</span>
              <select
                value={form.hawzaNodeId ?? ""}
                onChange={(e) => setForm({ ...form, hawzaNodeId: e.target.value ? Number(e.target.value) : null })}
                className="w-full riwaq-pill rounded-2xl h-11 px-3 text-sm cursor-pointer"
              >
                <option value="">— بدون —</option>
                {hawzas.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
            {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
            <div className="flex gap-2">
              <button disabled={busy} className="flex-1 h-11 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">
                حفظ
              </button>
              <button type="button" onClick={() => setForm(null)} className="h-11 px-4 rounded-2xl riwaq-pill text-sm cursor-pointer">
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
