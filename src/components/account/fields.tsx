"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { COUNTRIES, CITY_SUGGESTIONS, COUNTRY_BY_CODE } from "@/lib/student";
import { useAccountT } from "./use-account-t";

export const inputClass =
  "w-full riwaq-pill rounded-2xl px-4 h-12 text-[15px] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--gold)] transition";

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-[var(--text-muted)]">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>}
    </div>
  );
}

/** Emoji flag from an ISO country code ("IQ" → 🇮🇶). */
function flag(code: string): string {
  return String.fromCodePoint(...[...code.toUpperCase()].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** Unique dial codes, in the same order as the country list. */
const DIALS = Array.from(new Map(COUNTRIES.map((c) => [c.dial, c])).values());

export function PhoneField({
  dial,
  phone,
  onDial,
  onPhone,
}: {
  dial: string;
  phone: string;
  onDial: (v: string) => void;
  onPhone: (v: string) => void;
}) {
  const { a } = useAccountT();
  const id = useId();
  return (
    <Field label={a.phone} htmlFor={id}>
      {/* Numbers read left-to-right even on RTL pages. */}
      <div className="flex gap-2" dir="ltr">
        <select
          aria-label={a.dialCode}
          value={dial}
          onChange={(e) => onDial(e.target.value)}
          className="riwaq-pill rounded-2xl h-12 px-2 text-sm text-[var(--text-main)] focus:outline-none focus:border-[var(--gold)] cursor-pointer shrink-0"
        >
          {DIALS.map((c) => (
            <option key={c.dial} value={c.dial}>
              {flag(c.code)} {c.dial}
            </option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={phone}
          onChange={(e) => onPhone(e.target.value)}
          placeholder={a.phonePlaceholder}
          className={`${inputClass} min-w-0 text-start`}
          required
        />
      </div>
    </Field>
  );
}

export function PasswordField({
  label,
  value,
  onChange,
  hint,
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  autoComplete: "current-password" | "new-password";
}) {
  const { a } = useAccountT();
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          minLength={autoComplete === "new-password" ? 4 : undefined}
          className={`${inputClass} pe-12`}
          required
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={a.showPassword}
          aria-pressed={show}
          className="absolute inset-y-0 end-0 w-12 flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
        >
          {show ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
        </button>
      </div>
    </Field>
  );
}

export function GenderField({ value, onChange }: { value: string; onChange: (v: "male" | "female") => void }) {
  const { a } = useAccountT();
  return (
    <div className="space-y-1.5" role="radiogroup" aria-label={a.gender}>
      <span className="block text-xs font-semibold text-[var(--text-muted)]">{a.gender}</span>
      <div className="grid grid-cols-2 gap-2">
        {(["male", "female"] as const).map((g) => (
          <button
            key={g}
            type="button"
            role="radio"
            aria-checked={value === g}
            onClick={() => onChange(g)}
            className={`h-12 rounded-2xl text-sm font-semibold border transition cursor-pointer ${
              value === g
                ? "bg-[var(--gold-soft)] border-[var(--gold)] text-[var(--gold-dark)]"
                : "riwaq-pill text-[var(--text-main)]"
            }`}
          >
            {g === "male" ? a.male : a.female}
          </button>
        ))}
      </div>
    </div>
  );
}

const OTHER = "__other";

/** Country select with an "other" write-in; `value` is an ISO code or a written name. */
export function CountryField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { a, locale } = useAccountT();
  const id = useId();
  const known = !value || COUNTRY_BY_CODE.has(value);
  const [otherMode, setOtherMode] = useState(!known);
  return (
    <Field label={a.country} htmlFor={id}>
      <select
        id={id}
        value={otherMode ? OTHER : value}
        onChange={(e) => {
          if (e.target.value === OTHER) {
            setOtherMode(true);
            onChange("");
          } else {
            setOtherMode(false);
            onChange(e.target.value);
          }
        }}
        className={`${inputClass} cursor-pointer`}
        required
      >
        <option value="" disabled>
          {a.chooseCountry}
        </option>
        {COUNTRIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c[locale]}
          </option>
        ))}
        <option value={OTHER}>{a.otherCountry}</option>
      </select>
      {otherMode && (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={a.otherCountryPlaceholder}
          aria-label={a.otherCountryPlaceholder}
          className={`${inputClass} mt-2`}
          autoFocus
          required
        />
      )}
    </Field>
  );
}

export function CityField({ country, value, onChange }: { country: string; value: string; onChange: (v: string) => void }) {
  const { a } = useAccountT();
  const id = useId();
  const suggestions = CITY_SUGGESTIONS[country] ?? [];
  return (
    <Field label={a.city} htmlFor={id}>
      <input
        id={id}
        list={suggestions.length ? `${id}-list` : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={a.cityPlaceholder}
        autoComplete="address-level2"
        className={inputClass}
        required
      />
      {suggestions.length > 0 && (
        <datalist id={`${id}-list`}>
          {suggestions.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      )}
    </Field>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-2xl px-4 py-3 text-xs font-medium bg-red-500/10 text-red-600 dark:text-red-300 border border-red-500/20">
      {message}
    </div>
  );
}
