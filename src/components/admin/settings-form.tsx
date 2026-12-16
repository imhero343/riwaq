"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ContactInfo } from "@/lib/contact";

const FIELDS: Array<{ key: keyof ContactInfo; label: string; hint: string; placeholder: string; ltr?: boolean }> = [
  { key: "whatsapp", label: "رقم الواتساب", hint: "بالشكل الدولي. يظهر زر «راسلنا على واتساب».", placeholder: "+9647xxxxxxxxx", ltr: true },
  { key: "phone", label: "رقم الاتصال", hint: "بالشكل الدولي. يظهر زر «اتصل بنا».", placeholder: "+9647xxxxxxxxx", ltr: true },
  { key: "telegram", label: "تلگرام", hint: "اسم المستخدم بدون @ أو رابط t.me", placeholder: "riwaq", ltr: true },
  { key: "email", label: "البريد الإلكتروني", hint: "", placeholder: "name@example.com", ltr: true },
  { key: "teamName", label: "اسم الجهة المسؤولة", hint: "يظهر في صفحة «من نحن». فارغ = «فريق رِواق».", placeholder: "فريق رِواق" },
];

export function SettingsForm({ initial }: { initial: ContactInfo }) {
  const router = useRouter();
  const [form, setForm] = useState<ContactInfo>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      className="riwaq-card p-5 sm:p-6 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMsg(null);
        try {
          const res = await fetch("/api/admin/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          });
          const data = await res.json().catch(() => ({}));
          setMsg(res.ok ? { ok: true, text: "تم الحفظ" } : { ok: false, text: data.error ?? "تعذّر الحفظ" });
          if (res.ok) router.refresh();
        } catch {
          setMsg({ ok: false, text: "تعذّر الاتصال بالخادم" });
        } finally {
          setBusy(false);
        }
      }}
    >
      {FIELDS.map((f) => (
        <label key={f.key} className="block space-y-1.5">
          <span className="block text-sm font-semibold">{f.label}</span>
          <input
            value={form[f.key]}
            onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
            placeholder={f.placeholder}
            dir={f.ltr ? "ltr" : undefined}
            className="w-full riwaq-pill rounded-2xl h-11 px-4 text-sm focus:outline-none focus:border-[var(--gold)] text-start"
          />
          {f.hint && <span className="block text-[11px] text-[var(--text-muted)]">{f.hint}</span>}
        </label>
      ))}
      <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
        تنبيه: هذه الأرقام ستكون ظاهرة لكل زوار الموقع.
      </p>
      {msg && (
        <p className={`text-sm font-semibold ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600"}`}>{msg.text}</p>
      )}
      <button disabled={busy} className="h-11 px-6 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-60 cursor-pointer">
        {busy ? "جارٍ الحفظ…" : "حفظ"}
      </button>
    </form>
  );
}
