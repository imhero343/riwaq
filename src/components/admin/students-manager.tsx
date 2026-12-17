"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, KeyRound, ShieldCheck, Trash2, X } from "lucide-react";
import { ASSIGNABLE_ROLES, ROLE_LABELS, isStaffRole, type AssignableRole } from "@/lib/roles";

interface StudentRow {
  id: number;
  name: string;
  phone: string;
  gender: string | null;
  countryLabel: string;
  city: string | null;
  hawzaLabel: string | null;
  stageName: string | null;
  teacherStatus: string | null;
  role: string;
  institutionId: number | null;
  institutionName: string | null;
  createdAt: string;
}

const ROLE_HINTS: Record<AssignableRole, string> = {
  student: "يقرأ ويؤشّر وينضم إلى الصفوف.",
  teacher: "ينشئ صفوفاً وينشر تأشيراته لطلابها أو في صفحة الكتاب.",
  reviewer: "أستاذ، ويراجع أيضاً محتوى الكتب المسندة إليه.",
  manager: "يرى أساتذة مؤسسته ويطلب إضافة أستاذ أو حذفه.",
  editor: "يدخل لوحة التحكم ويعدّل الكتب والشجرة والمحتوى، بدون إدارة الحسابات والإعدادات.",
  admin: "صلاحية كاملة: الحسابات وكلمات المرور والكتب والإعدادات. أعطها لمن تثق به فقط.",
};

async function call(url: string, method: "PATCH" | "DELETE", body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.error ?? "تعذّر الحفظ";
  } catch {
    return "تعذّر الاتصال بالخادم";
  }
}

export function StudentsManager({
  students,
  institutions,
  meId,
}: {
  students: StudentRow[];
  institutions: Array<{ id: number; name: string }>;
  /** The signed-in admin: their own role can't be changed here. */
  meId: number;
}) {
  const router = useRouter();
  const [resetFor, setResetFor] = useState<StudentRow | null>(null);
  const [roleFor, setRoleFor] = useState<StudentRow | null>(null);
  const [roleValue, setRoleValue] = useState<AssignableRole>("student");
  const [institutionValue, setInstitutionValue] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(fn: () => Promise<string | null>, ok?: string) {
    setBusy(true);
    setMessage(null);
    const err = await fn();
    setBusy(false);
    setMessage(err ?? ok ?? null);
    if (!err) router.refresh();
    return !err;
  }

  if (students.length === 0) {
    return <p className="riwaq-card p-6 text-center text-sm text-[var(--text-muted)]">لا توجد حسابات بهذا البحث.</p>;
  }

  return (
    <div className="space-y-3">
      {message && <p className="rounded-2xl px-4 py-3 text-sm riwaq-pill-soft">{message}</p>}
      <ul className="space-y-2">
        {students.map((s) => (
          <li key={s.id} className="riwaq-card p-4 flex flex-wrap items-start gap-3">
            <div className="flex-1 min-w-56 space-y-1">
              <p className="font-bold">
                {s.name}
                <span className="ms-2 text-xs font-normal text-[var(--text-muted)]">
                  {s.gender === "female" ? "أنثى" : s.gender === "male" ? "ذكر" : ""}
                </span>
                {s.role !== "student" && (
                  <span className="ms-2 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--gold-soft)] text-[var(--gold-dark)]">
                    {ROLE_LABELS[s.role] ?? s.role}
                    {s.institutionName ? ` · ${s.institutionName}` : ""}
                  </span>
                )}
              </p>
              <p className="text-sm text-[var(--text-muted)]">
                <bdi dir="ltr">{s.phone}</bdi>
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {[s.countryLabel, s.city].filter(Boolean).join(" · ")}
                {s.hawzaLabel && <> — {s.hawzaLabel}{s.stageName ? ` › ${s.stageName}` : ""}</>}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">سجّل في {new Date(s.createdAt).toLocaleDateString("ar")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {s.teacherStatus === "pending" && (
                <>
                  <span className="text-xs font-semibold text-[var(--gold-dark)]">يطلب حساب أستاذ</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => call(`/api/admin/students/${s.id}`, "PATCH", { teacherStatus: "approved" }), `صار ${s.name} أستاذاً`)}
                    className="h-9 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden /> قبول
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => call(`/api/admin/students/${s.id}`, "PATCH", { teacherStatus: "rejected" }))}
                    className="h-9 px-3 rounded-xl riwaq-pill text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden /> رفض
                  </button>
                </>
              )}
              {s.id !== meId && (
              <button
                type="button"
                onClick={() => {
                  setRoleFor(s);
                  setRoleValue((ASSIGNABLE_ROLES as readonly string[]).includes(s.role) ? (s.role as AssignableRole) : "student");
                  setInstitutionValue(s.institutionId);
                  setMessage(null);
                }}
                className="h-9 px-3 rounded-xl riwaq-pill text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden /> الصلاحية
              </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setResetFor(s);
                  setPassword("");
                  setMessage(null);
                }}
                className="h-9 px-3 rounded-xl riwaq-pill text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden /> تغيير كلمة المرور
              </button>
              {!isStaffRole(s.role) && s.id !== meId && (
              <button
                type="button"
                disabled={busy}
                aria-label={`حذف ${s.name}`}
                onClick={() => {
                  if (confirm(`حذف حساب ${s.name} نهائياً؟ تُحذف معه كل بياناته ولا يمكن التراجع.`)) {
                    run(() => call(`/api/admin/students/${s.id}`, "DELETE"), "تم حذف الحساب");
                  }
                }}
                className="h-9 w-9 rounded-xl riwaq-pill inline-flex items-center justify-center text-red-600 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden />
              </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {roleFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-label="صلاحية الحساب">
          <div className="absolute inset-0 bg-black/45" onClick={() => setRoleFor(null)} />
          <form
            className="relative riwaq-card p-6 w-full max-w-md space-y-4 max-h-[90dvh] overflow-y-auto"
            onSubmit={async (e) => {
              e.preventDefault();
              const needsInstitution = roleValue === "manager";
              if (needsInstitution && !institutionValue) {
                setMessage("اختر المؤسسة التي يديرها");
                return;
              }
              if (
                roleValue === "admin" &&
                roleFor.role !== "admin" &&
                !window.confirm(`منح «${roleFor.name}» صلاحية مشرف كاملة؟ سيتمكن من إدارة كل الحسابات والإعدادات.`)
              ) {
                return;
              }
              const ok = await run(
                () =>
                  call(`/api/admin/students/${roleFor.id}`, "PATCH", {
                    role: roleValue,
                    institutionId: roleValue === "student" || isStaffRole(roleValue) ? null : institutionValue,
                  }),
                `صار ${roleFor.name}: ${ROLE_LABELS[roleValue]}`
              );
              if (ok) setRoleFor(null);
            }}
          >
            <h2 className="font-bold">صلاحية {roleFor.name}</h2>
            <fieldset className="space-y-2">
              <legend className="sr-only">نوع الحساب</legend>
              {ASSIGNABLE_ROLES.map((r) => (
                <label
                  key={r}
                  className={`flex items-start gap-3 rounded-2xl p-3 border cursor-pointer ${
                    roleValue === r ? "border-[var(--gold)] bg-[var(--gold-soft)]" : "border-[var(--border-soft)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    checked={roleValue === r}
                    onChange={() => setRoleValue(r)}
                    className="mt-1 accent-[var(--gold)]"
                  />
                  <span>
                    <span className="block text-sm font-bold">{ROLE_LABELS[r]}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">{ROLE_HINTS[r]}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {roleValue !== "student" && !isStaffRole(roleValue) && (
              <label className="block space-y-1">
                <span className="block text-xs font-semibold text-[var(--text-muted)]">
                  {roleValue === "manager" ? "المؤسسة التي يديرها" : "المؤسسة التي يدرّس فيها (اختياري)"}
                </span>
                <select
                  value={institutionValue ?? ""}
                  onChange={(e) => setInstitutionValue(e.target.value ? Number(e.target.value) : null)}
                  className="w-full riwaq-pill rounded-2xl h-11 px-3 text-sm cursor-pointer"
                >
                  <option value="">— بدون —</option>
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
                {institutions.length === 0 && (
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    لا توجد مؤسسات بعد. أضفها من صفحة «المؤسسات».
                  </span>
                )}
              </label>
            )}
            {roleValue === "reviewer" && (
              <p className="text-[11px] text-[var(--text-muted)]">بعد الحفظ، كلّفه بالكتب من صفحة «مراجعة الأساتذة».</p>
            )}
            {message && <p className="text-xs font-semibold text-red-600">{message}</p>}
            <div className="flex gap-2">
              <button disabled={busy} className="flex-1 h-11 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">
                حفظ
              </button>
              <button type="button" onClick={() => setRoleFor(null)} className="h-11 px-4 rounded-2xl riwaq-pill text-sm cursor-pointer">
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {resetFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal aria-label="تغيير كلمة المرور">
          <div className="absolute inset-0 bg-black/45" onClick={() => setResetFor(null)} />
          <form
            className="relative riwaq-card p-6 w-full max-w-sm space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await run(
                () => call(`/api/admin/students/${resetFor.id}`, "PATCH", { password }),
                `تم تغيير كلمة مرور ${resetFor.name}، وخرج من كل الأجهزة.`
              );
              if (ok) setResetFor(null);
            }}
          >
            <h2 className="font-bold">كلمة مرور جديدة لـ {resetFor.name}</h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              تأكد من هوية الطالب قبل التغيير، ثم أبلغه بكلمة المرور الجديدة، ويستطيع تغييرها من صفحة حسابه.
            </p>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={4}
              required
              autoComplete="new-password"
              placeholder="4 أحرف على الأقل"
              className="w-full riwaq-pill rounded-2xl h-11 px-4 text-sm focus:outline-none focus:border-[var(--gold)]"
            />
            <div className="flex gap-2">
              <button disabled={busy} className="flex-1 h-11 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold cursor-pointer">
                حفظ
              </button>
              <button type="button" onClick={() => setResetFor(null)} className="h-11 px-4 rounded-2xl riwaq-pill text-sm cursor-pointer">
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
