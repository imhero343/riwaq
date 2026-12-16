import { z } from "zod";

/** Public contact details shown on the About page, the footer and the login page. */
export interface ContactInfo {
  phone: string; // for calls, "+9647…"
  whatsapp: string; // "+9647…"
  telegram: string; // username without @, or a t.me link
  email: string;
  teamName: string; // who runs the site, e.g. "فريق رِواق"
}

export const EMPTY_CONTACT: ContactInfo = { phone: "", whatsapp: "", telegram: "", email: "", teamName: "" };

const phoneLike = z
  .string()
  .trim()
  .max(24)
  .refine((v) => v === "" || /^\+?\d[\d\s-]{6,20}$/.test(v), "رقم غير صالح، اكتبه بالشكل الدولي مثل ‎+9647xxxxxxxxx");

export const contactSchema = z.object({
  phone: phoneLike,
  whatsapp: phoneLike,
  telegram: z.string().trim().max(80),
  email: z.union([z.literal(""), z.string().trim().email("بريد غير صالح").max(120)]),
  teamName: z.string().trim().max(80),
});

export function digitsOnly(phone: string): string {
  return phone.replace(/[^\d]/g, "");
}

export function telHref(phone: string): string {
  return `tel:+${digitsOnly(phone)}`;
}

export function whatsappHref(phone: string, text?: string): string {
  const base = `https://wa.me/${digitsOnly(phone)}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function telegramHref(value: string): string {
  const v = value.trim();
  if (/^https?:\/\//.test(v)) return v;
  return `https://t.me/${v.replace(/^@/, "").replace(/^t\.me\//, "")}`;
}

/** "+9647701234567" → "+964 770 123 4567" for display. */
export function formatPhone(phone: string): string {
  const d = digitsOnly(phone);
  if (d.startsWith("964") && d.length === 13) return `+964 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`;
  return phone.startsWith("+") ? phone : `+${d}`;
}

export function hasContact(c: ContactInfo): boolean {
  return Boolean(c.phone || c.whatsapp || c.telegram || c.email);
}
