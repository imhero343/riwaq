"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageCircle, Phone, UserRound } from "lucide-react";
import { ABOUT_MESSAGES } from "@/lib/about-i18n";
import { telHref, whatsappHref } from "@/lib/contact";
import { COUNTRY_BY_CODE, normalizePhone, safeNext } from "@/lib/student";
import {
  CityField,
  CountryField,
  Field,
  FormError,
  GenderField,
  PasswordField,
  PhoneField,
  inputClass,
} from "./fields";
import { useAccountT } from "./use-account-t";

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="max-w-md mx-auto px-4 py-8 sm:py-12">
      <div className="riwaq-card p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <span className="w-14 h-14 rounded-2xl flex items-center justify-center bg-[var(--gold-soft)]">
            <UserRound className="w-7 h-7 text-[var(--gold-dark)]" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-main)]">{title}</h1>
            <p className="text-xs text-[var(--text-muted)] mt-1">{subtitle}</p>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

async function post(url: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method: "POST",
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

export function LoginForm({ next, contact }: { next?: string; contact?: { whatsapp: string; phone: string } }) {
  const { a, locale } = useAccountT();
  const about = ABOUT_MESSAGES[locale];
  const router = useRouter();
  const [dial, setDial] = useState("+964");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await post("/api/account/login", { dial, phone, password });
    setBusy(false);
    if (err) {
      setError(err === "network" ? a.failed : err);
      return;
    }
    router.replace(safeNext(next));
    router.refresh();
  }

  return (
    <AuthCard title={a.loginTitle} subtitle={a.loginSubtitle}>
      <form onSubmit={submit} className="space-y-4">
        <PhoneField dial={dial} phone={phone} onDial={setDial} onPhone={setPhone} />
        <PasswordField label={a.password} value={password} onChange={setPassword} autoComplete="current-password" />
        <FormError message={error} />
        <button
          type="submit"
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
        >
          {busy ? "…" : a.loginButton}
        </button>
      </form>
      <details className="rounded-2xl riwaq-pill-soft px-4 py-3 text-xs">
        <summary className="cursor-pointer font-semibold text-[var(--text-main)]">{a.forgotTitle}</summary>
        <p className="mt-2 text-[var(--text-muted)] leading-relaxed">{a.forgotBody}</p>
        {(contact?.whatsapp || contact?.phone) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {contact.whatsapp && (
              <a
                href={whatsappHref(contact.whatsapp, about.forgotMessage(phone ? normalizePhone(phone, dial) ?? `${dial} ${phone}` : ""))}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-2xl bg-[#1FA855] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4" aria-hidden />
                {about.forgotWhatsapp}
              </a>
            )}
            {contact.phone && (
              <a href={telHref(contact.phone)} className="h-10 px-4 rounded-2xl riwaq-pill text-xs font-bold inline-flex items-center gap-2">
                <Phone className="w-4 h-4 text-[var(--gold-dark)]" aria-hidden />
                {about.call}
              </a>
            )}
          </div>
        )}
      </details>
      <p className="text-center text-sm text-[var(--text-muted)]">
        {a.noAccount}{" "}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="font-bold text-[var(--gold-dark)]">
          {a.createOne}
        </Link>
      </p>
    </AuthCard>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const { a } = useAccountT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"" | "male" | "female">("");
  const [country, setCountry] = useState("IQ");
  const [city, setCity] = useState("");
  const [dial, setDial] = useState("+964");
  const [dialTouched, setDialTouched] = useState(false);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function changeCountry(v: string) {
    setCountry(v);
    // The phone code follows the country until the student picks one themselves.
    const c = COUNTRY_BY_CODE.get(v);
    if (c && !dialTouched) setDial(c.dial);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!gender) {
      setError(a.gender);
      return;
    }
    setBusy(true);
    setError(null);
    const err = await post("/api/account/register", { name, gender, country, city, dial, phone, password });
    setBusy(false);
    if (err) {
      setError(err === "network" ? a.failed : err);
      return;
    }
    router.replace(safeNext(next));
    router.refresh();
  }

  return (
    <AuthCard title={a.registerTitle} subtitle={a.whyAccount}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={a.name} htmlFor="reg-name">
          <input
            id="reg-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={a.namePlaceholder}
            autoComplete="name"
            className={inputClass}
            required
            minLength={2}
          />
        </Field>
        <GenderField value={gender} onChange={setGender} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <CountryField value={country} onChange={changeCountry} />
          <CityField country={country} value={city} onChange={setCity} />
        </div>
        <PhoneField
          dial={dial}
          phone={phone}
          onDial={(v) => {
            setDial(v);
            setDialTouched(true);
          }}
          onPhone={setPhone}
        />
        <PasswordField
          label={a.password}
          hint={a.passwordHint}
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />
        <FormError message={error} />
        <button
          type="submit"
          disabled={busy}
          className="w-full h-12 rounded-2xl bg-[var(--navy)] text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
        >
          {busy ? "…" : a.registerButton}
        </button>
      </form>
      <p className="text-center text-sm text-[var(--text-muted)]">
        {a.haveAccount}{" "}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-bold text-[var(--gold-dark)]">
          {a.signIn}
        </Link>
      </p>
    </AuthCard>
  );
}
