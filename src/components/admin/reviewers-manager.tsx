"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardCheck, Pencil, Trash2, UserPlus, X } from "lucide-react";
import type { BookReviewProgress } from "@/lib/review-data";

interface ReviewerRow {
  id: number;
  name: string;
  email: string;
  scholarId: number | null;
  bookIds: number[];
}

interface FormState {
  id: number | null;
  name: string;
  email: string;
  password: string;
  scholarId: number | null;
  bookIds: number[];
}

const EMPTY_FORM: FormState = { id: null, name: "", email: "", password: "", scholarId: null, bookIds: [] };

export function ReviewersManager({
  reviewers,
  books,
  progress,
  scholars,
}: {
  reviewers: ReviewerRow[];
  books: Array<{ id: number; title: string }>;
  progress: BookReviewProgress[];
  scholars: Array<{ id: number; name: string }>;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const bookTitle = useMemo(() => new Map(books.map((b) => [b.id, b.title])), [books]);
  const reviewersByBook = useMemo(() => {
    const m = new Map<number, string[]>();
    for (const r of reviewers) for (const b of r.bookIds) m.set(b, [...(m.get(b) ?? []), r.name]);
    return m;
  }, [reviewers]);

  async function save() {
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const isNew = form.id === null;
      const res = await fetch(isNew ? "/api/admin/reviewers" : `/api/admin/reviewers/${form.id}`, {
        method: isNew ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          ...(isNew ? { email: form.email } : {}),
          ...(form.password ? { password: form.password } : {}),
          scholarId: form.scholarId,
          bookIds: form.bookIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "تعذّر الحفظ");
        return;
      }
      setForm(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function remove(r: ReviewerRow) {
    if (!confirm(`حذف حساب «${r.name}»؟ تبقى ملاحظاته ومراجعاته محفوظة.`)) return;
    const res = await fetch(`/api/admin/reviewers/${r.id}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-main)]">مراجعة الأساتذة</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            أنشئ حساباً لكل أستاذ وكلّفه بالكتب. الأستاذ يدخل من صفحة الدخول نفسها ويرى فقط الكتب المسندة إليه.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setForm({ ...EMPTY_FORM });
          }}
          className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
          style={{ backgroundColor: "var(--navy)" }}
        >
          <UserPlus className="w-4 h-4" aria-hidden />
          <span>إضافة أستاذ مراجع</span>
        </button>
      </div>

      {/* Reviewers */}
      <section className="riwaq-card p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-main)]">الأساتذة المراجعون ({reviewers.length})</h2>
        {reviewers.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">لا يوجد أساتذة مراجعون بعد.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-soft)]">
            {reviewers.map((r) => (
              <li key={r.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--text-main)]">{r.name}</div>
                  <div className="text-xs text-[var(--text-muted)]" dir="ltr">
                    {r.email}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1">
                    {r.bookIds.length === 0
                      ? "لم يُكلَّف بأي كتاب"
                      : r.bookIds.map((b) => bookTitle.get(b) ?? `#${b}`).join("، ")}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`تعديل ${r.name}`}
                    onClick={() => {
                      setError(null);
                      setForm({ id: r.id, name: r.name, email: r.email, password: "", scholarId: r.scholarId, bookIds: r.bookIds });
                    }}
                    className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer hover:border-[var(--gold)]"
                  >
                    <Pencil className="w-4 h-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label={`حذف ${r.name}`}
                    onClick={() => remove(r)}
                    className="w-9 h-9 rounded-xl riwaq-pill flex items-center justify-center cursor-pointer hover:border-red-400 text-red-600"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Book progress */}
      <section className="riwaq-card p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-[var(--gold)]" aria-hidden />
          <span>تقدّم المراجعة حسب الكتاب</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-[var(--text-muted)]">
              <tr className="text-start">
                <th className="text-start font-medium py-2">الكتاب</th>
                <th className="text-start font-medium py-2">المراجع</th>
                <th className="text-start font-medium py-2">المعتمد</th>
                <th className="text-start font-medium py-2">يحتاج تصحيح</th>
                <th className="text-start font-medium py-2">ملاحظات مفتوحة</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-soft)]">
              {progress.map((p) => {
                const pct = p.total ? Math.round((p.approved / p.total) * 100) : 0;
                return (
                  <tr key={p.bookId}>
                    <td className="py-2.5 font-semibold text-[var(--text-main)]">{p.title}</td>
                    <td className="py-2.5 text-[var(--text-muted)]">{reviewersByBook.get(p.bookId)?.join("، ") ?? "—"}</td>
                    <td className="py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        {p.approved === p.total && p.total > 0 && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden />
                        )}
                        {p.approved}/{p.total} ({pct}%)
                      </span>
                    </td>
                    <td className="py-2.5 text-amber-700 dark:text-amber-300">{p.needsFix || "—"}</td>
                    <td className="py-2.5">{p.openNotes || "—"}</td>
                    <td className="py-2.5 text-end">
                      <Link href={`/review/books/${p.bookId}`} className="text-[var(--gold-dark)] font-semibold hover:underline">
                        فتح المراجعة
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/45" onClick={() => setForm(null)} />
          <div className="relative z-10 w-full max-w-lg max-h-[90vh] overflow-y-auto riwaq-card p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-main)]">
                {form.id === null ? "إضافة أستاذ مراجع" : `تعديل ${form.name}`}
              </h2>
              <button type="button" aria-label="إغلاق" onClick={() => setForm(null)} className="w-8 h-8 rounded-lg riwaq-pill flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">اسم الأستاذ (كما يظهر في ختم المراجعة)</span>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="الشيخ فلان الفلاني"
                className="w-full riwaq-pill rounded-xl px-3 py-2 text-sm"
              />
            </label>
            {form.id === null && (
              <label className="block space-y-1 text-xs">
                <span className="text-[var(--text-muted)]">البريد الإلكتروني (للدخول)</span>
                <input
                  type="email"
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full riwaq-pill rounded-xl px-3 py-2 text-sm"
                />
              </label>
            )}
            <label className="block space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">
                {form.id === null ? "كلمة المرور" : "كلمة مرور جديدة (اتركها فارغة لعدم التغيير)"}
              </span>
              <input
                type="password"
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full riwaq-pill rounded-xl px-3 py-2 text-sm"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[var(--text-muted)]">ربطه بصفحة أستاذ في الموقع (اختياري)</span>
              <select
                value={form.scholarId ?? ""}
                onChange={(e) => setForm({ ...form, scholarId: e.target.value ? Number(e.target.value) : null })}
                className="w-full riwaq-pill rounded-xl px-3 py-2 text-sm"
              >
                <option value="">— بدون —</option>
                {scholars.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="space-y-2">
              <legend className="text-xs text-[var(--text-muted)] mb-1">الكتب المسندة إليه</legend>
              <div className="max-h-56 overflow-y-auto space-y-1 pe-1">
                {books.map((b) => (
                  <label key={b.id} className="flex items-center gap-2 text-sm px-2 py-1.5 rounded-lg hover:bg-[var(--pill-soft)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.bookIds.includes(b.id)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          bookIds: e.target.checked ? [...form.bookIds, b.id] : form.bookIds.filter((x) => x !== b.id),
                        })
                      }
                    />
                    <span>{b.title}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {error && <p className="text-xs text-red-600">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setForm(null)} className="px-4 py-2 rounded-xl text-sm riwaq-pill cursor-pointer">
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={save}
                className="px-5 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: "var(--navy)" }}
              >
                {saving ? "جارٍ الحفظ…" : "حفظ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
